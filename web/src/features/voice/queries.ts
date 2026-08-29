import { queryOptions } from "@tanstack/react-query"

import type { BestBuyTier } from "@shared/scores"
import type { VoiceAction, VoiceMessage } from "@shared/voice"
import type { AnalysisContent } from "@web/features/game-detail/queries"
import { authorizedFetch, client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

export interface VoiceTurnResponse {
  transcript: string
  reply: string
  action: VoiceAction | null
}

export const voiceCapabilitiesQuery = queryOptions({
  queryKey: queryKeys.voice.capabilities,
  queryFn: ({ signal }) =>
    unwrap(client.api.voice.capabilities.get({ fetch: { signal } })),
})

export async function sendVoiceTurn(input: {
  audio: Blob | null
  text: string | null
  tier: BestBuyTier
  history: readonly VoiceMessage[]
  signal: AbortSignal
}): Promise<VoiceTurnResponse> {
  let question = input.text ?? ""
  if (input.audio !== null) {
    const extension = input.audio.type.includes("mp4") ? "mp4" : "webm"
    const heard = await unwrap(
      client.api.voice.transcribe.post(
        {
          audio: new File([input.audio], `turn.${extension}`, {
            type: input.audio.type,
          }),
        },
        { fetch: { signal: input.signal } }
      )
    )
    question = heard.text
  }
  if (question.trim().length === 0) {
    return { transcript: "", reply: "", action: null }
  }
  return unwrap(
    client.api.voice.ask.post(
      {
        text: question,
        tier: input.tier,
        history: JSON.stringify(input.history),
      },
      { fetch: { signal: input.signal } }
    )
  )
}

const DEEP_DIVE_POLL_MS = 4000
const DEEP_DIVE_MAX_WAIT_MS = 300_000
const MAX_POLL_ERRORS = 5

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer)
        reject(new Error("cancelled"))
      },
      { once: true }
    )
  })
}

export async function runDeepDive(
  universeId: number,
  signal: AbortSignal
): Promise<AnalysisContent> {
  await unwrap(
    client.api
      .games({ universeId })
      .ai.generate.post({ force: false }, { fetch: { signal } })
  )
  const deadline = Date.now() + DEEP_DIVE_MAX_WAIT_MS
  let consecutiveErrors = 0
  while (Date.now() < deadline) {
    await delay(DEEP_DIVE_POLL_MS, signal)
    try {
      const payload = await unwrap(
        client.api.games({ universeId }).ai.get({ fetch: { signal } })
      )
      consecutiveErrors = 0
      if (payload.status === "ready") return payload.content
      if (payload.status !== "generating") {
        throw new Error("The analysis did not complete.")
      }
    } catch (error) {
      if (signal.aborted) throw error
      consecutiveErrors += 1
      if (consecutiveErrors >= MAX_POLL_ERRORS) throw error
    }
  }
  throw new Error("The analysis is taking longer than expected.")
}

export async function fetchSpokenReply(
  text: string,
  signal: AbortSignal
): Promise<Blob> {
  const response = await authorizedFetch("/api/voice/speak", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  })
  if (!response.ok) {
    throw new Error("The spoken reply could not be generated.")
  }
  return response.blob()
}
