import type { AnalysisContent } from "@web/features/game-detail/queries"

const MAX_SPOKEN_CHARS = 560

function firstOf(items: readonly string[]): string | null {
  const entry = items.find((item) => item.trim().length > 0)
  return entry === undefined ? null : entry.trim()
}

function trimSentence(text: string): string {
  const clean = text.replaceAll(/\s+/g, " ").trim()
  const stop = clean.indexOf(". ")
  return stop > 0 ? clean.slice(0, stop + 1) : clean
}

export function spokenDeepDive(
  gameName: string,
  content: AnalysisContent
): string {
  const parts: string[] = [
    `Analysis for ${gameName} is ready.`,
    `${content.investmentRating}, scoring ${content.acquisitionAttractivenessScore} out of ten.`,
    trimSentence(content.executiveSummary),
  ]
  const strength = firstOf(content.strengths)
  if (strength !== null) {
    parts.push(`Biggest strength: ${trimSentence(strength)}`)
  }
  const risk = firstOf(content.risks)
  if (risk !== null) {
    parts.push(`Biggest risk: ${trimSentence(risk)}`)
  }
  parts.push("The full write up is on the game page.")

  const spoken = parts.join(" ").replaceAll(/\s+/g, " ").trim()
  if (spoken.length <= MAX_SPOKEN_CHARS) return spoken
  const cut = spoken.slice(0, MAX_SPOKEN_CHARS)
  const lastStop = cut.lastIndexOf(". ")
  return lastStop > 0 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}...`
}
