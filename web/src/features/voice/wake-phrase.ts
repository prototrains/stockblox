const WAKE_PATTERN =
  /\b(?:hey|hi|hello|ok|okay|yo)[\s,]+stock[\s-]*(?:blox|blocks?|box|bloc)\b[\s,.!?]*/i

export function hasWakePhrase(transcript: string): boolean {
  return WAKE_PATTERN.test(transcript)
}

export function stripWakePhrase(transcript: string): string {
  return transcript.replace(WAKE_PATTERN, "").trim()
}
