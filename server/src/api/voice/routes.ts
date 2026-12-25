import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import { enforceSharedRateLimit } from "@server/api/lifecycle"
import { literalUnion } from "@server/api/validation"
import { isRecord } from "@server/core/guards"
import { answerVoiceTurn } from "@server/voice/agent"
import {
  speechEnabled,
  synthesizeSpeech,
  transcribeAudio,
  transcriptionEnabled,
} from "@server/voice/speech"
import { BEST_BUY_TIERS } from "@shared/scores"
import { VOICE_LIMITS, type VoiceMessage } from "@shared/voice"

const TURN_TIMEOUT_MS = 120_000

const askBody = t.Object({
  text: t.String({ minLength: 1, maxLength: 500 }),
  tier: t.Optional(literalUnion(BEST_BUY_TIERS)),
  history: t.Optional(t.String({ maxLength: 8000 })),
})

const transcribeBody = t.Object({ audio: t.File({ maxSize: "4m" }) })

const speakBody = t.Object({
  text: t.String({ minLength: 1, maxLength: VOICE_LIMITS.spokenLength }),
})

function parseHistory(raw: string | undefined): VoiceMessage[] {
  if (raw === undefined) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const messages: VoiceMessage[] = []
    for (const entry of parsed) {
      if (!isRecord(entry)) continue
      const role = entry["role"]
      const content = entry["content"]
      if (role !== "user" && role !== "assistant") continue
      if (typeof content !== "string") continue
      messages.push({ role, content })
    }
    return messages
  } catch {
    return []
  }
}

async function runTurn(
  userId: string,
  question: string,
  history: string | undefined,
  tier: (typeof BEST_BUY_TIERS)[number] | undefined
) {
  if (question.length === 0) {
    return { transcript: "", reply: "", action: null }
  }
  const turn = await answerVoiceTurn(
    userId,
    question,
    parseHistory(history),
    tier ?? "mid",
    AbortSignal.timeout(TURN_TIMEOUT_MS)
  )
  return { transcript: question, reply: turn.reply, action: turn.action }
}

export const voiceRoutes = new Elysia({ name: "voice", prefix: "/api/voice" })
  .use(authMacro)
  .get(
    "/capabilities",
    () => ({
      transcription: transcriptionEnabled(),
      speech: speechEnabled(),
    }),
    { auth: true }
  )
  .post(
    "/ask",
    ({ body, set, userId }) => {
      enforceSharedRateLimit("voiceTurn", userId, set.headers)
      return runTurn(userId, body.text.trim(), body.history, body.tier)
    },
    { auth: true, body: askBody }
  )
  .post(
    "/transcribe",
    async ({ body, set, userId }) => {
      enforceSharedRateLimit("voiceTurn", userId, set.headers)
      return { text: await transcribeAudio(body.audio) }
    },
    { auth: true, body: transcribeBody, type: "multipart/form-data" }
  )
  .post(
    "/speak",
    async ({ body, set, userId }) => {
      enforceSharedRateLimit("voiceTurn", userId, set.headers)
      const audio = await synthesizeSpeech(body.text)
      set.headers["content-type"] = "audio/mpeg"
      return new Response(audio)
    },
    { auth: true, body: speakBody }
  )
