import { queryOptions } from "@tanstack/react-query"

import type { BestBuyTier } from "@shared/scores"
import type { VoiceAction, VoiceMessage } from "@shared/voice"
import { client } from "@web/lib/api/client"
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
  const payload: {
    tier: BestBuyTier
    history: string
    audio?: File
    text?: string
  } = {
    tier: input.tier,
    history: JSON.stringify(input.history),
  }
  if (input.audio !== null) {
    payload.audio = new File([input.audio], "turn.webm", {
      type: input.audio.type,
    })
  }
  if (input.text !== null) payload.text = input.text
  return unwrap(
    client.api.voice.turn.post(payload, { fetch: { signal: input.signal } })
  )
}

export async function fetchSpokenReply(
  text: string,
  signal: AbortSignal
): Promise<Blob> {
  const response = await client.api.voice.speak.post(
    { text },
    { fetch: { signal } }
  )
  if (response.error !== null) {
    throw new Error("The spoken reply could not be generated.")
  }
  return response.data as unknown as Blob
}
