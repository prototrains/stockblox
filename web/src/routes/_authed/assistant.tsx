import { createFileRoute } from "@tanstack/react-router"

import { VoiceAssistant } from "@web/features/voice/assistant"

export const Route = createFileRoute("/_authed/assistant")({
  component: VoiceAssistant,
})
