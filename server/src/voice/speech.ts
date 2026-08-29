import { config } from "@server/config"
import { internalError } from "@server/core/errors"
import { isRecord } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { SECOND_MS } from "@shared/time"

const log = createLogger("voice-speech")

const TRANSCRIBE_ENDPOINT = "https://api.aquavoice.com/v1/audio/transcriptions"
const TRANSCRIBE_MODEL = "avalon-v1.5"
const SPEECH_ENDPOINT = "https://api.elevenlabs.io/v1/text-to-speech"
const SPEECH_MODEL = "eleven_turbo_v2_5"
const TRANSCRIBE_TIMEOUT_MS = 45 * SECOND_MS
const SPEECH_TIMEOUT_MS = 45 * SECOND_MS

export function transcriptionEnabled(): boolean {
  return config.voice.transcriptionApiKey !== null
}

export function speechEnabled(): boolean {
  return config.voice.speechApiKey !== null
}

export async function transcribeAudio(audio: File): Promise<string> {
  const apiKey = config.voice.transcriptionApiKey
  if (apiKey === null) {
    throw internalError("Voice transcription is not configured.")
  }

  const form = new FormData()
  form.append("file", audio)
  form.append("model", TRANSCRIBE_MODEL)

  const response = await fetch(TRANSCRIBE_ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
  })
  if (!response.ok) {
    log.warn("Transcription failed", { status: response.status })
    throw internalError("Could not hear that. Try again.")
  }

  const payload: unknown = await response.json()
  const text = isRecord(payload) ? payload["text"] : null
  return typeof text === "string" ? text.trim() : ""
}

export async function synthesizeSpeech(text: string): Promise<ArrayBuffer> {
  const apiKey = config.voice.speechApiKey
  if (apiKey === null) {
    throw internalError("Voice playback is not configured.")
  }

  const response = await fetch(
    `${SPEECH_ENDPOINT}/${config.voice.speechVoiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({ text, model_id: SPEECH_MODEL }),
      signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
    }
  )
  if (!response.ok) {
    log.warn("Speech synthesis failed", { status: response.status })
    throw internalError("Could not generate the spoken reply.")
  }
  return response.arrayBuffer()
}
