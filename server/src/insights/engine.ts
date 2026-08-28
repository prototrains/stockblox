import { and, eq } from "drizzle-orm"

import { getScore } from "@server/api/games/score"
import { config } from "@server/config"
import { KeyedJobQueue } from "@server/core/job-queue"
import { createLogger } from "@server/core/logger"
import { db } from "@server/db"
import type { games } from "@server/db/schema/games"
import {
  insightArtifacts,
  type InsightArtifactState,
} from "@server/db/schema/insight-artifacts"
import {
  type ArtifactPayload,
  resolveArtifactPayload,
} from "@server/insights/artifacts"
import {
  decodeAnalysisContent,
  decodeRevenueContent,
  type InsightContent,
  type InsightContentByKind,
  type RevenueContent,
} from "@server/insights/content"
import {
  completeLlmChat,
  extractJsonObject,
  isLlmConfigured,
} from "@server/insights/llm"
import {
  ANALYSIS_PROMPT_VERSION,
  ANALYSIS_SYSTEM_PROMPT,
  buildAnalysisUserPrompt,
} from "@server/insights/prompts/analysis"
import {
  buildRevenueUserPrompt,
  REVENUE_PROMPT_VERSION,
  REVENUE_SYSTEM_PROMPT,
} from "@server/insights/prompts/revenue"
import {
  fetchAnalysisWebResearch,
  fetchRevenueWebResearch,
} from "@server/insights/research"
import {
  fetchLiveGameSignals,
  fetchMonetizationSnapshot,
} from "@server/roblox/signals"
import type { ScoreResult } from "@server/scores/engine"
import type { InsightKind } from "@shared/insights"
import { HOUR_MS, MINUTE_MS } from "@shared/time"

const log = createLogger("insights")

const GENERATION_CONCURRENCY = 2
const GENERATION_TIMEOUT_MS = 10 * MINUTE_MS
const MAX_LOGGED_OUTPUT_CHARS = 300

const PARSE_FAILURE_MESSAGE =
  "The model returned output that could not be parsed. Regenerate to retry."
const GENERATION_FAILURE_MESSAGE =
  "The generation failed. Generate again to retry."

type GameRow = typeof games.$inferSelect

interface InsightSpec<Content> {
  promptVersion: number
  systemPrompt: string
  maxOutputTokens: number
  temperature: number
  cooldownMs: number
  label: string
  decodeContent: (value: unknown) => Content | null
  buildUserPrompt: (
    game: GameRow,
    score: ScoreResult,
    signal: AbortSignal
  ) => Promise<string>
}

type GenerationOutcome =
  | { status: "ok"; content: InsightContent; modelId: string }
  | { status: "error"; message: string; modelId: string }

const generationQueue = new KeyedJobQueue({
  concurrency: GENERATION_CONCURRENCY,
  timeoutMs: GENERATION_TIMEOUT_MS,
})

function artifactKey(universeId: number, kind: InsightKind): string {
  return `${kind}:${universeId}`
}

export function isGenerationActive(
  universeId: number,
  kind: InsightKind
): boolean {
  return generationQueue.isActive(artifactKey(universeId, kind))
}

export function insightRequestPolicy(kind: InsightKind): {
  cooldownMs: number
  label: string
} {
  const spec = INSIGHT_SPECS[kind]
  return { cooldownMs: spec.cooldownMs, label: spec.label }
}

async function analysisUserPrompt(
  game: GameRow,
  score: ScoreResult,
  signal: AbortSignal
): Promise<string> {
  const [revenueContent, webResearch, liveSignals, monetization] =
    await Promise.all([
      ensureRevenueContent(game, signal),
      fetchAnalysisWebResearch(game, score, signal),
      fetchLiveGameSignals(game),
      fetchMonetizationSnapshot(game.universeId, game.rootPlaceId),
    ])
  return buildAnalysisUserPrompt({
    game,
    score,
    liveSignals,
    monetization,
    webResearch,
    revenueContent,
  })
}

async function revenueUserPrompt(
  game: GameRow,
  score: ScoreResult,
  signal: AbortSignal
): Promise<string> {
  const [monetization, webFindings, liveSignals] = await Promise.all([
    fetchMonetizationSnapshot(game.universeId, game.rootPlaceId),
    fetchRevenueWebResearch(game.name, signal),
    fetchLiveGameSignals(game),
  ])
  return buildRevenueUserPrompt({
    game,
    score,
    monetization,
    webFindings,
    liveSignals,
  })
}

const INSIGHT_SPECS: {
  [Kind in InsightKind]: InsightSpec<InsightContentByKind[Kind]>
} = {
  analysis: {
    promptVersion: ANALYSIS_PROMPT_VERSION,
    systemPrompt: ANALYSIS_SYSTEM_PROMPT,
    maxOutputTokens: 5000,
    temperature: 0.4,
    cooldownMs: HOUR_MS,
    label: "acquisition analysis",
    decodeContent: decodeAnalysisContent,
    buildUserPrompt: analysisUserPrompt,
  },
  revenue: {
    promptVersion: REVENUE_PROMPT_VERSION,
    systemPrompt: REVENUE_SYSTEM_PROMPT,
    maxOutputTokens: 2800,
    temperature: 0.35,
    cooldownMs: 30 * MINUTE_MS,
    label: "revenue estimate",
    decodeContent: decodeRevenueContent,
    buildUserPrompt: revenueUserPrompt,
  },
}

function artifactMatches(universeId: number, kind: InsightKind) {
  return and(
    eq(insightArtifacts.universeId, universeId),
    eq(insightArtifacts.kind, kind)
  )
}

export async function readInsightPayload<Kind extends InsightKind>(
  universeId: number,
  kind: Kind
): Promise<ArtifactPayload<InsightContentByKind[Kind]>> {
  const spec = INSIGHT_SPECS[kind]
  const rows = await db
    .select()
    .from(insightArtifacts)
    .where(artifactMatches(universeId, kind))
  return resolveArtifactPayload({
    row: rows[0] ?? null,
    isGenerating: isGenerationActive(universeId, kind),
    currentPromptVersion: spec.promptVersion,
    decodeContent: spec.decodeContent,
  })
}

const generatingState = {
  status: "generating",
} satisfies InsightArtifactState

async function persistGenerating(
  universeId: number,
  kind: InsightKind,
  startedAtMs: number
): Promise<void> {
  await db
    .insert(insightArtifacts)
    .values({
      universeId,
      kind,
      generatedAt: startedAtMs,
      modelId: config.llm.model,
      promptVersion: INSIGHT_SPECS[kind].promptVersion,
      state: generatingState,
    })
    .onConflictDoUpdate({
      target: [insightArtifacts.universeId, insightArtifacts.kind],
      set: { generatedAt: startedAtMs, state: generatingState },
    })
}

async function persistOutcome(
  universeId: number,
  kind: InsightKind,
  startedAtMs: number,
  outcome: GenerationOutcome
): Promise<void> {
  const currentPromptVersion = INSIGHT_SPECS[kind].promptVersion
  const changes =
    outcome.status === "ok"
      ? {
          state: { status: "ok" } satisfies InsightArtifactState,
          content: outcome.content,
          promptVersion: currentPromptVersion,
        }
      : {
          state: {
            status: "error",
            message: outcome.message,
          } satisfies InsightArtifactState,
        }
  await db
    .insert(insightArtifacts)
    .values({
      universeId,
      kind,
      generatedAt: startedAtMs,
      modelId: outcome.modelId,
      promptVersion: currentPromptVersion,
      ...changes,
    })
    .onConflictDoUpdate({
      target: [insightArtifacts.universeId, insightArtifacts.kind],
      set: { generatedAt: startedAtMs, modelId: outcome.modelId, ...changes },
    })
}

async function ensureRevenueContent(
  game: GameRow,
  signal: AbortSignal
): Promise<RevenueContent | null> {
  const existing = await readInsightPayload(game.universeId, "revenue")
  if (existing.status === "ready") return existing.content
  if (!isLlmConfigured()) return null

  const key = artifactKey(game.universeId, "revenue")
  const startedAtMs = Date.now()
  if (!generationQueue.isActive(key)) {
    await persistGenerating(game.universeId, "revenue", startedAtMs)
  }
  await generationQueue.runNested(key, signal, (jobSignal) =>
    runGeneration(game, "revenue", startedAtMs, jobSignal)
  )

  const refreshed = await readInsightPayload(game.universeId, "revenue")
  return refreshed.status === "ready" ? refreshed.content : null
}

function failureMessageFrom(error: unknown): string {
  const message = error instanceof Error ? error.message.trim() : ""
  return message.length > 0 ? message : GENERATION_FAILURE_MESSAGE
}

async function runGeneration(
  game: GameRow,
  kind: InsightKind,
  startedAtMs: number,
  signal: AbortSignal
): Promise<void> {
  const spec = INSIGHT_SPECS[kind]
  try {
    const score = await getScore(game.universeId)
    const completion = await completeLlmChat(
      {
        systemPrompt: spec.systemPrompt,
        userPrompt: await spec.buildUserPrompt(game, score, signal),
        maxTokens: spec.maxOutputTokens,
        temperature: spec.temperature,
      },
      signal
    )
    const content = spec.decodeContent(extractJsonObject(completion.content))
    if (content === null) {
      log.warn(
        "The model returned output that did not match the insight shape",
        {
          universeId: game.universeId,
          kind,
          output: completion.content.slice(0, MAX_LOGGED_OUTPUT_CHARS),
        }
      )
      await persistOutcome(game.universeId, kind, startedAtMs, {
        status: "error",
        message: PARSE_FAILURE_MESSAGE,
        modelId: completion.modelId,
      })
      return
    }
    await persistOutcome(game.universeId, kind, startedAtMs, {
      status: "ok",
      content,
      modelId: completion.modelId,
    })
  } catch (error) {
    log.warn("An insight generation failed", {
      universeId: game.universeId,
      kind,
      error,
    })
    await persistOutcome(game.universeId, kind, startedAtMs, {
      status: "error",
      message: failureMessageFrom(error),
      modelId: config.llm.model,
    })
  }
}

export async function startInsightGeneration(
  game: GameRow,
  kind: InsightKind
): Promise<number> {
  const startedAtMs = Date.now()
  await persistGenerating(game.universeId, kind, startedAtMs)
  void generationQueue.enqueue(artifactKey(game.universeId, kind), (signal) =>
    runGeneration(game, kind, startedAtMs, signal)
  )
  return startedAtMs
}
