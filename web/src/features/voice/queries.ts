import { queryOptions } from "@tanstack/react-query"

import type { BestBuyTier } from "@shared/scores"
import type { VoiceAction, VoiceMessage } from "@shared/voice"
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

export async function transcribeOnly(
  audio: Blob,
  signal: AbortSignal
): Promise<string> {
  const extension = audio.type.includes("mp4") ? "mp4" : "webm"
  const heard = await unwrap(
    client.api.voice.transcribe.post(
      { audio: new File([audio], `turn.${extension}`, { type: audio.type }) },
      { fetch: { signal } }
    )
  )
  return heard.text
}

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
