export interface VoiceAction {
  kind: "analyze"
  universeId: number
  gameName: string
}

export interface VoiceMessage {
  role: "user" | "assistant"
  content: string
}

export const VOICE_LIMITS = {
  spokenLength: 900,
  historyTurns: 6,
} as const

export const VOICE_PROMPTS = [
  "What are the best games to look at today?",
  "Why that one?",
  "Run a deeper analysis on it",
] as const
