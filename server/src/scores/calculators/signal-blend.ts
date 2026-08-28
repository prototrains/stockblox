export const MAX_POINTS = 10
export const NEUTRAL_POINTS = MAX_POINTS / 2

const MIN_POINTS = 0

export interface WeightedSignal {
  weight: number
  points: number
}

export function clampPoints(points: number): number {
  return Math.min(MAX_POINTS, Math.max(MIN_POINTS, points))
}

export function ratioPoints(ratio: number, span: number): number {
  if (ratio <= 0) return MIN_POINTS
  const scaled = Math.log(ratio) / Math.log(span)
  return NEUTRAL_POINTS + NEUTRAL_POINTS * Math.min(1, Math.max(-1, scaled))
}

export function blendSignals(
  candidates: readonly (WeightedSignal | null)[],
  priorWeight: number
): number {
  let weightedPoints = NEUTRAL_POINTS * priorWeight
  let totalWeight = priorWeight
  for (const signal of candidates) {
    if (signal === null || signal.weight <= 0) continue
    weightedPoints += signal.points * signal.weight
    totalWeight += signal.weight
  }
  return clampPoints(weightedPoints / totalWeight)
}

export function signalWeight(
  candidates: readonly (WeightedSignal | null)[]
): number {
  let total = 0
  for (const signal of candidates) {
    if (signal === null || signal.weight <= 0) continue
    total += signal.weight
  }
  return total
}
