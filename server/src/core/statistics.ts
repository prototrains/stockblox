export interface WeightedValue {
  weight: number
  value: number
}

export function average(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((total, value) => total + value, 0) / values.length
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = values.toSorted((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle] ?? null
  const lower = sorted[middle - 1]
  const upper = sorted[middle]
  if (lower === undefined || upper === undefined) return null
  return (lower + upper) / 2
}

export function weightedMedian(
  values: readonly WeightedValue[]
): number | null {
  const sorted = values.toSorted((left, right) => left.value - right.value)
  const totalWeight = sorted.reduce((total, entry) => total + entry.weight, 0)
  if (totalWeight <= 0) return null
  const target = totalWeight / 2
  let cumulative = 0
  for (const entry of sorted) {
    cumulative += entry.weight
    if (cumulative >= target) return entry.value
  }
  return null
}

interface LaggedPair {
  current: number
  lagged: number
}

const MIN_CORRELATION_PAIRS = 8

export function lagCorrelation(
  series: readonly number[],
  lag: number
): number | null {
  if (series.length < lag + MIN_CORRELATION_PAIRS) return null
  const pairs: LaggedPair[] = []
  for (const [index, value] of series.entries()) {
    const pastValue = series[index - lag]
    if (index < lag || pastValue === undefined) continue
    pairs.push({ current: value, lagged: pastValue })
  }

  const meanCurrent = average(pairs.map((pair) => pair.current))
  const meanLagged = average(pairs.map((pair) => pair.lagged))
  let covariance = 0
  let varianceCurrent = 0
  let varianceLagged = 0
  for (const pair of pairs) {
    const deltaCurrent = pair.current - meanCurrent
    const deltaLagged = pair.lagged - meanLagged
    covariance += deltaCurrent * deltaLagged
    varianceCurrent += deltaCurrent * deltaCurrent
    varianceLagged += deltaLagged * deltaLagged
  }
  if (varianceCurrent <= 0 || varianceLagged <= 0) return null
  return covariance / Math.sqrt(varianceCurrent * varianceLagged)
}
