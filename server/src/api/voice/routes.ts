import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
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
import type { VoiceMessage } from "@shared/voice"

const MAX_SPOKEN_CHARS = 600

const turnBody = t.Object({
  audio: t.Optional(t.File()),
  text: t.Optional(t.String({ maxLength: 500 })),
  tier: t.Optional(literalUnion(BEST_BUY_TIERS)),
  history: t.Optional(t.String({ maxLength: 8000 })),
})

const speakBody = t.Object({
  text: t.String({ minLength: 1, maxLength: MAX_SPOKEN_CHARS }),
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
    "/turn",
    async ({ body, userId }) => {
      const spoken =
        body.audio === undefined ? "" : await transcribeAudio(body.audio)
      const question = spoken.length > 0 ? spoken : (body.text ?? "")
      if (question.length === 0) {
        return { transcript: "", reply: "", action: null }
      }
      const turn = await answerVoiceTurn(
        userId,
        question,
        parseHistory(body.history),
        body.tier ?? "mid",
        AbortSignal.timeout(120_000)
      )
      return {
        transcript: question,
        reply: turn.reply,
        action: turn.action,
      }
    },
    { auth: true, body: turnBody, type: "multipart/form-data" }
  )
  .post(
    "/speak",
    async ({ body, set }) => {
      const audio = await synthesizeSpeech(body.text)
      set.headers["content-type"] = "audio/mpeg"
      return new Response(audio)
    },
    { auth: true, body: speakBody }
  )
