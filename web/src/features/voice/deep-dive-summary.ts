import { VOICE_LIMITS } from "@shared/voice"
import type { AnalysisContent } from "@web/features/game-detail/queries"
import { formatUsd } from "@web/lib/format"

function firstOf(items: readonly string[]): string | null {
  const entry = items.find((item) => item.trim().length > 0)
  return entry === undefined ? null : entry.trim()
}

function trimSentence(text: string): string {
  const clean = text.replaceAll(/\s+/g, " ").trim()
  const stop = clean.indexOf(". ")
  const sentence = stop > 0 ? clean.slice(0, stop) : clean
  return sentence.replace(/[.!?]+$/, "")
}

function lowerFirst(text: string): string {
  return text.length === 0 ? text : text[0]?.toLowerCase() + text.slice(1)
}

export function spokenDeepDive(
  gameName: string,
  content: AnalysisContent
): string {
  const sentences: string[] = []

  sentences.push(
    `I have finished looking at ${gameName}. My read is ${content.investmentRating.trim()}, and I would put it at ${content.acquisitionAttractivenessScore} out of ten on the acquisition scale.`
  )

  const strength = firstOf(content.strengths)
  if (strength !== null) {
    sentences.push(
      `It has that going for it because ${lowerFirst(trimSentence(strength))}.`
    )
  }

  const weakness = firstOf(content.weaknesses) ?? firstOf(content.risks)
  if (weakness !== null) {
    sentences.push(
      `The thing holding it back is that ${lowerFirst(trimSentence(weakness))}.`
    )
  }

  const step = content.acquisitionValuation.postAcquisitionSteps.find(
    (entry) => entry.action.trim().length > 0
  )
  if (step !== undefined) {
    sentences.push(
      `First thing I would do after buying is ${lowerFirst(trimSentence(step.action))}.`
    )
  }

  const low = content.acquisitionValuation.priceRangeLowUsd
  const high = content.acquisitionValuation.priceRangeHighUsd
  if (high > 0) {
    sentences.push(
      `A fair price looks like ${formatUsd(low)} to ${formatUsd(high)}.`
    )
  }

  sentences.push("Want me to save it to your watchlist?")

  const spoken = sentences.join(" ").replaceAll(/\s+/g, " ").trim()
  if (spoken.length <= VOICE_LIMITS.spokenLength) return spoken
  const cut = spoken.slice(0, VOICE_LIMITS.spokenLength - 3)
  const lastStop = cut.lastIndexOf(". ")
  return lastStop > 0 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}...`
}
