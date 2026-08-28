import { AppError } from "@server/core/errors"
import type { insightArtifacts } from "@server/db/schema/insight-artifacts"
import { MINUTE_MS } from "@shared/time"

const INTERRUPTED_MESSAGE =
  "The previous run did not finish. Generate again to retry."

export type ArtifactPayload<Content> =
  | { status: "none" }
  | { status: "generating"; startedAtMs: number; content: Content | null }
  | { status: "ready"; generatedAtMs: number; content: Content }
  | { status: "stale"; generatedAtMs: number }
  | {
      status: "error"
      generatedAtMs: number
      message: string
      content: Content | null
    }

interface ArtifactPayloadInput<Content> {
  row: typeof insightArtifacts.$inferSelect | null
  isGenerating: boolean
  currentPromptVersion: number
  decodeContent: (value: unknown) => Content | null
}

export function resolveArtifactPayload<Content>(
  input: ArtifactPayloadInput<Content>
): ArtifactPayload<Content> {
  const row = input.row
  if (row === null) return { status: "none" }

  const content =
    row.promptVersion >= input.currentPromptVersion
      ? input.decodeContent(row.content)
      : null

  const state = row.state
  switch (state.status) {
    case "generating":
      return input.isGenerating
        ? { status: "generating", startedAtMs: row.generatedAt, content }
        : {
            status: "error",
            generatedAtMs: row.generatedAt,
            message: INTERRUPTED_MESSAGE,
            content,
          }
    case "ok":
      return content === null
        ? { status: "stale", generatedAtMs: row.generatedAt }
        : { status: "ready", generatedAtMs: row.generatedAt, content }
    case "error":
      return {
        status: "error",
        generatedAtMs: row.generatedAt,
        message: state.message,
        content,
      }
    default: {
      const unhandledState: never = state
      throw new Error(
        `Unhandled artifact state ${JSON.stringify(unhandledState)}`
      )
    }
  }
}

interface GenerationGate {
  isGenerating: boolean
  lastRequestedAtMs: number | null
  cooldownMs: number
  label: string
}

export function assertGenerationAllowed(
  gate: GenerationGate,
  now: number
): void {
  if (gate.isGenerating) {
    throw new AppError(
      "GENERATION_IN_FLIGHT",
      `A fresh ${gate.label} for this game is already being generated. It will appear shortly.`
    )
  }
  if (gate.lastRequestedAtMs === null) return
  const availableAtMs = gate.lastRequestedAtMs + gate.cooldownMs
  if (availableAtMs <= now) return
  const cooldownMinutes = Math.max(1, Math.round(gate.cooldownMs / MINUTE_MS))
  throw new AppError(
    "GENERATION_COOLDOWN",
    `You already requested a ${gate.label} for this game in the last ${cooldownMinutes} minutes.`,
    { availableAtMs }
  )
}
