import { listBestBuys } from "@server/api/games/best-buys"
import { isRecord, readString } from "@server/core/guards"
import { completeLlmChat, extractJsonObject } from "@server/insights/llm"
import type { BestBuyTier } from "@shared/scores"
import {
  VOICE_LIMITS,
  type VoiceAction,
  type VoiceMessage,
} from "@shared/voice"

const BRIEFING_SIZE = 8
const REPLY_MAX_TOKENS = 1600
const REPLY_TEMPERATURE = 0.3
const REPLY_MAX_CHARS = 420
const REPLY_TIMEOUT_MS = 45_000

const REPLY_FIELD_PATTERN = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/

function salvageReply(raw: string): string {
  const match = REPLY_FIELD_PATTERN.exec(raw)
  if (match?.[1] === undefined) {
    return raw
      .replaceAll(/[{}[\]"]/g, " ")
      .replaceAll(/\s+/g, " ")
      .trim()
  }
  return match[1]
    .replaceAll(String.raw`\"`, '"')
    .replaceAll(String.raw`\n`, " ")
    .replaceAll(String.raw`\\`, "\\")
    .trim()
}

const SYSTEM_PROMPT = `You are the StockBlox voice assistant, speaking aloud to a Roblox studio owner or investor who has a couple of minutes on their phone.

You will be given a briefing: a JSON list of real games drawn from the StockBlox database moments ago.

Absolute rules about numbers:
- Every figure you say must come from the briefing. Never invent, round beyond one decimal, or recall a number from memory.
- If the briefing does not contain what was asked, say so plainly and offer what you do have.
- Refer to games by name. Do not read out universe ids.

How to speak:
- This is spoken aloud, so write for the ear: short sentences, no markdown, no bullet points, no emoji, no URLs.
- Lead with the answer. Two or three sentences is usually right, and never more than four.
- Name at most three games unless asked for more.
- When asked why, give the reasoning from the stats you were given: the acquisition score, the estimated monthly revenue, the price range, current players, visits, favourites, how many days we have observed it, and the evidence confidence.
- Estimates are estimates. Say "estimated" when quoting revenue or a price range.
- playing is players in game right now, visits and favouritedCount are lifetime totals, observedDays is how long StockBlox has tracked it.

The action field is almost always null. Answer from the briefing.

Set action to analyze only when the caller explicitly asks for a deep dive, a full analysis, an AI analysis, or a detailed report on one specific game. A deep dive takes minutes and locks the conversation, so never start one because a question merely sounds involved. Questions about which games to look at, why one ranks where it does, revenue, price, players, growth or risk are all answered from the briefing with action null.

When you do start one, say you are on it and that it will take a moment before you report back.

Reply with a JSON object: {"reply": string, "action": null | {"kind": "analyze", "universeId": number}}`

interface VoiceBriefingGame {
  universeId: number
  name: string
  playing: number
  visits: number
  favoritedCount: number
  estimatedMonthlyUsd: number
  priceRangeLow: number
  priceRangeHigh: number
  acquisitionScore: number
  growthScore: number | null
  investmentRating: string
  evidence: string
  observedDays: number
}

export interface VoiceTurnResult {
  reply: string
  action: VoiceAction | null
  briefing: VoiceBriefingGame[]
}

async function buildBriefing(
  userId: string,
  tier: BestBuyTier
): Promise<VoiceBriefingGame[]> {
  const page = await listBestBuys({ tier, limit: BRIEFING_SIZE }, userId)
  return page.items.map((item) => ({
    universeId: item.universeId,
    name: item.name,
    playing: item.playing,
    visits: item.visits,
    favoritedCount: item.favoritedCount,
    estimatedMonthlyUsd: item.estimatedMonthlyUsd,
    priceRangeLow: item.priceRangeLow,
    priceRangeHigh: item.priceRangeHigh,
    acquisitionScore: item.acquisitionScore,
    growthScore: item.growthScore,
    investmentRating: item.investmentRating,
    evidence: item.evidence,
    observedDays: item.observedDays,
  }))
}

function actionFrom(
  value: unknown,
  briefing: readonly VoiceBriefingGame[]
): VoiceAction | null {
  if (!isRecord(value)) return null
  if (readString(value["kind"]) !== "analyze") return null
  const universeId = value["universeId"]
  if (typeof universeId !== "number") return null
  const known = briefing.find((game) => game.universeId === universeId)
  if (known === undefined) return null
  return { kind: "analyze", universeId, gameName: known.name }
}

function clampReply(reply: string): string {
  const spoken = reply.replaceAll(/\s+/g, " ").trim()
  if (spoken.length <= REPLY_MAX_CHARS) return spoken
  const cut = spoken.slice(0, REPLY_MAX_CHARS)
  const lastStop = cut.lastIndexOf(". ")
  return lastStop > 0 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}...`
}

export async function answerVoiceTurn(
  userId: string,
  question: string,
  history: readonly VoiceMessage[],
  tier: BestBuyTier,
  signal: AbortSignal
): Promise<VoiceTurnResult> {
  const briefing = await buildBriefing(userId, tier)
  const recent = history.slice(-VOICE_LIMITS.historyTurns)
  const conversation = recent
    .map((message) => `${message.role}: ${message.content}`)
    .join("\n")

  const userPrompt = [
    `<briefing>${JSON.stringify(briefing)}</briefing>`,
    conversation.length > 0
      ? `<conversation_so_far>\n${conversation}\n</conversation_so_far>`
      : "",
    `<caller_said>${question}</caller_said>`,
    "Reply with only the JSON object, including the action field.",
  ]
    .filter((section) => section.length > 0)
    .join("\n\n")

  const completion = await completeLlmChat(
    {
      systemPrompt: SYSTEM_PROMPT,
      userPrompt,
      maxTokens: REPLY_MAX_TOKENS,
      temperature: REPLY_TEMPERATURE,
      timeoutMs: REPLY_TIMEOUT_MS,
    },
    signal
  )

  const parsed = extractJsonObject(completion.content)
  if (!isRecord(parsed)) {
    return {
      reply: clampReply(salvageReply(completion.content)),
      action: null,
      briefing,
    }
  }

  const reply = readString(parsed["reply"]) ?? ""
  return {
    reply: clampReply(
      reply.length > 0 ? reply : salvageReply(completion.content)
    ),
    action: actionFrom(parsed["action"], briefing),
    briefing,
  }
}
