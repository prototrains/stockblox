import { average, lagCorrelation, median } from "@server/core/statistics"
import type { BadgeDailyPoint } from "@server/scores/calculators/badge-signals"
import { bookmarkPoints } from "@server/scores/calculators/bookmark"
import type {
  CcuTrajectorySignals,
  CcuTrendDirection,
} from "@server/scores/calculators/ccu-trajectory"
import type { DailyVisitsDelta } from "@server/scores/calculators/daily-snapshots"
import type { DauEstimate } from "@server/scores/calculators/dau"
import {
  genreProfileFor,
  type RetentionBenchmark,
} from "@server/scores/calculators/genre-profile"
import {
  blendSignals,
  NEUTRAL_POINTS,
  ratioPoints,
  signalWeight,
  type WeightedSignal,
} from "@server/scores/calculators/signal-blend"
import type { EstimateConfidence, RetentionMethod } from "@shared/scores"
import { DAY_MS } from "@shared/time"

const BENCHMARK_STRENGTH = 1
const STRENGTH_MIN = 0.4
const STRENGTH_MAX = 2.4
const STRENGTH_STEP = 0.05
const STRENGTH_EPSILON = 1e-9

const CURVE_HORIZON_DAYS = 45
const CURVE_MIN_COHORT_DAYS = 21
const CURVE_MIN_EVALUATED_DAYS = 14
const CURVE_MIN_COHORT_COVERAGE = 0.7
const CURVE_MIN_FIT_QUALITY = 0.25
const CURVE_FULL_FIT_QUALITY = 0.65
const CURVE_FULL_EVALUATED_DAYS = 28
const CURVE_HIGH_SUPPORT = 0.7
const CURVE_MEDIUM_SUPPORT = 0.35
const CURVE_MIN_BENCHMARK_WEIGHT = 0.15
const CURVE_MAX_BENCHMARK_WEIGHT = 0.6

const MIX_MIN_AGE_DAYS = 120
const MIX_MAX_HORIZON_DAYS = 365
const MIX_MIN_DAU_PER_NEW_PLAYER = 1.5
const MIX_MAX_DAU_PER_NEW_PLAYER = 25

const MIN_SIGNAL_DAYS = 7
const SIGNAL_PRIOR_WEIGHT = 0.8
const SIGNAL_STRENGTH_SPAN = 0.25
const SIGNALS_MEDIUM_WEIGHT = 2.2

const CONSISTENCY_WEIGHT = 1
const CONSISTENCY_MIN_DAYS = 14
const CONSISTENCY_FULL_DAYS = 30
const NEUTRAL_PEAK_CONSISTENCY = 0.75
const PEAK_CONSISTENCY_SPAN = 1.4

const TREND_WEIGHT = 0.9

const RHYTHM_WEIGHT = 0.7
const RHYTHM_MIN_DAYS = 21
const RHYTHM_MAX_MISSING_FRACTION = 0.2
const RHYTHM_LAG_DAYS = 7
const RHYTHM_NEUTRAL_CORRELATION = 0.45
const RHYTHM_CORRELATION_SPAN = 0.35

const BOOKMARK_WEIGHT = 0.9

const GROUP_GROWTH_WEIGHT = 0.4
const GROUP_GROWTH_POINTS = 6
const GROUP_SHRINK_POINTS = 4

const D1_BOUNDS = { min: 0.05, max: 0.6 } as const
const D7_BOUNDS = { min: 0.01, max: 0.3 } as const
const D30_BOUNDS = { min: 0.002, max: 0.15 } as const

const TREND_RETENTION_POINTS: Record<CcuTrendDirection, number> = {
  surging: 6.5,
  rising: 6,
  flat: 5,
  declining: 3.5,
  collapsing: 2,
  unknown: 5,
}

const MIX_TREND_ALLOWED: Record<CcuTrendDirection, boolean> = {
  surging: false,
  rising: true,
  flat: true,
  declining: true,
  collapsing: false,
  unknown: false,
}

const MIX_BENCHMARK_WEIGHT: Record<EstimateConfidence, number> = {
  high: 0.3,
  medium: 0.4,
  low: 0.55,
}

export interface RetentionEstimate {
  d1Pct: number
  d7Pct: number
  d30Pct: number
  method: RetentionMethod
  confidence: EstimateConfidence
  benchmarkD1Pct: number
  benchmarkD7Pct: number
  benchmarkD30Pct: number
}

interface RetentionInput {
  genre: string
  ageDays: number | null
  trajectory: CcuTrajectorySignals
  visitsDeltas: readonly DailyVisitsDelta[]
  visitsPerDay30d: number | null
  favoritesPerDay30d: number | null
  newPlayersSeries: readonly BadgeDailyPoint[]
  newPlayersPerDay: number | null
  dau: DauEstimate | null
  groupMemberGrowthPerDay: number | null
}

interface FractionBounds {
  min: number
  max: number
}

interface StrengthFit {
  strength: number
  cost: number
}

interface CurveFit {
  strength: number
  fitQuality: number
  evaluatedDays: number
}

interface EvaluatedDay {
  dau: number
  cohorts: number[]
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function clampFraction(value: number, bounds: FractionBounds): number {
  return Math.min(bounds.max, Math.max(bounds.min, value))
}

function toPercent(fraction: number): number {
  return Math.round(fraction * 1000) / 10
}

function benchmarkRetentionAt(
  benchmark: RetentionBenchmark,
  dayOffset: number
): number {
  if (dayOffset <= 0) return 1
  if (dayOffset <= 1) return benchmark.d1
  const logDay = Math.log(1 + dayOffset)
  if (dayOffset <= 7) {
    const share = (logDay - Math.log(2)) / (Math.log(8) - Math.log(2))
    return benchmark.d1 * (benchmark.d7 / benchmark.d1) ** share
  }
  const share = (logDay - Math.log(8)) / (Math.log(31) - Math.log(8))
  return benchmark.d7 * (benchmark.d30 / benchmark.d7) ** share
}

function benchmarkCurve(
  benchmark: RetentionBenchmark,
  horizonDays: number
): number[] {
  const curve: number[] = []
  for (let dayOffset = 0; dayOffset <= horizonDays; dayOffset += 1) {
    curve.push(benchmarkRetentionAt(benchmark, dayOffset))
  }
  return curve
}

function bestStrengthFit(costOf: (strength: number) => number): StrengthFit {
  let best: StrengthFit = {
    strength: STRENGTH_MIN,
    cost: Number.POSITIVE_INFINITY,
  }
  for (
    let strength = STRENGTH_MIN;
    strength <= STRENGTH_MAX + STRENGTH_EPSILON;
    strength += STRENGTH_STEP
  ) {
    const cost = costOf(strength)
    if (cost < best.cost) best = { strength, cost }
  }
  return best
}

function shrinkStrength(strength: number, benchmarkWeight: number): number {
  return strength * (1 - benchmarkWeight) + BENCHMARK_STRENGTH * benchmarkWeight
}

function buildEstimate(
  strength: number,
  benchmark: RetentionBenchmark,
  method: RetentionMethod,
  confidence: EstimateConfidence
): RetentionEstimate {
  const d1 = clampFraction(benchmark.d1 ** strength, D1_BOUNDS)
  const d7 = clampFraction(Math.min(benchmark.d7 ** strength, d1), D7_BOUNDS)
  const d30 = clampFraction(Math.min(benchmark.d30 ** strength, d7), D30_BOUNDS)
  return {
    d1Pct: toPercent(d1),
    d7Pct: toPercent(d7),
    d30Pct: toPercent(d30),
    method,
    confidence,
    benchmarkD1Pct: toPercent(benchmark.d1),
    benchmarkD7Pct: toPercent(benchmark.d7),
    benchmarkD30Pct: toPercent(benchmark.d30),
  }
}

function calibratedDauByDay(
  input: RetentionInput,
  sessionsPerUser: number
): Map<number, number> {
  const dauByDay = new Map<number, number>()
  for (const delta of input.visitsDeltas) {
    dauByDay.set(delta.dayStart, delta.visits / sessionsPerUser)
  }
  const dau = input.dau
  if (dau === null || dau.estimate <= 0 || dauByDay.size === 0) return dauByDay
  const observedMean = average([...dauByDay.values()])
  if (observedMean <= 0) return dauByDay
  const factor = dau.estimate / observedMean
  for (const [dayTs, value] of dauByDay) dauByDay.set(dayTs, value * factor)
  return dauByDay
}

function evaluatedDaysFor(
  input: RetentionInput,
  baseCurve: readonly number[],
  sessionsPerUser: number
): EvaluatedDay[] {
  const dauByDay = calibratedDauByDay(input, sessionsPerUser)
  const cohortByDay = new Map<number, number>()
  for (const point of input.newPlayersSeries) {
    cohortByDay.set(point.dayTs - DAY_MS, point.value)
  }
  const cohortFill = median([...cohortByDay.values()]) ?? 0
  if (cohortFill <= 0) return []

  let curveMass = 0
  for (const weight of baseCurve) curveMass += weight

  const days: EvaluatedDay[] = []
  for (const [dayTs, dau] of dauByDay) {
    if (dau <= 0) continue
    const cohorts: number[] = []
    let observedMass = 0
    for (const [dayOffset, weight] of baseCurve.entries()) {
      const cohort = cohortByDay.get(dayTs - dayOffset * DAY_MS)
      if (cohort === undefined) {
        cohorts.push(cohortFill)
      } else {
        cohorts.push(cohort)
        observedMass += weight
      }
    }
    if (observedMass < curveMass * CURVE_MIN_COHORT_COVERAGE) continue
    days.push({ dau, cohorts })
  }
  return days
}

function fitCurveStrength(
  evaluated: readonly EvaluatedDay[],
  baseCurve: readonly number[]
): CurveFit | null {
  const observed = evaluated.map((day) => day.dau)
  const meanDau = average(observed)
  if (meanDau <= 0) return null

  let totalVariance = 0
  for (const value of observed) totalVariance += (value - meanDau) ** 2
  if (totalVariance <= 0) return null

  const best = bestStrengthFit((strength) => {
    const curve = baseCurve.map((value) => value ** strength)
    const cohortDriven = evaluated.map((day) => {
      let total = 0
      for (const [dayOffset, cohort] of day.cohorts.entries()) {
        total += cohort * (curve[dayOffset] ?? 0)
      }
      return total
    })
    const offset = Math.min(
      meanDau,
      Math.max(0, meanDau - average(cohortDriven))
    )
    let squaredError = 0
    for (const [index, value] of observed.entries()) {
      const delta = value - (offset + (cohortDriven[index] ?? 0))
      squaredError += delta * delta
    }
    return squaredError
  })

  return {
    strength: best.strength,
    fitQuality: 1 - best.cost / totalVariance,
    evaluatedDays: evaluated.length,
  }
}

function curveSupport(fit: CurveFit): number {
  const qualityShare = clampUnit(
    (fit.fitQuality - CURVE_MIN_FIT_QUALITY) /
      (CURVE_FULL_FIT_QUALITY - CURVE_MIN_FIT_QUALITY)
  )
  const daysShare = clampUnit(fit.evaluatedDays / CURVE_FULL_EVALUATED_DAYS)
  return qualityShare * daysShare
}

function curveConfidence(support: number): EstimateConfidence {
  if (support >= CURVE_HIGH_SUPPORT) return "high"
  if (support >= CURVE_MEDIUM_SUPPORT) return "medium"
  return "low"
}

function curveEstimate(
  input: RetentionInput,
  benchmark: RetentionBenchmark,
  sessionsPerUser: number
): RetentionEstimate | null {
  if (input.newPlayersSeries.length < CURVE_MIN_COHORT_DAYS) return null
  const baseCurve = benchmarkCurve(benchmark, CURVE_HORIZON_DAYS)
  const evaluated = evaluatedDaysFor(input, baseCurve, sessionsPerUser)
  if (evaluated.length < CURVE_MIN_EVALUATED_DAYS) return null

  const fit = fitCurveStrength(evaluated, baseCurve)
  if (fit === null || fit.fitQuality < CURVE_MIN_FIT_QUALITY) return null

  const support = curveSupport(fit)
  const benchmarkWeight =
    CURVE_MAX_BENCHMARK_WEIGHT +
    (CURVE_MIN_BENCHMARK_WEIGHT - CURVE_MAX_BENCHMARK_WEIGHT) * support
  return buildEstimate(
    shrinkStrength(fit.strength, benchmarkWeight),
    benchmark,
    "badgeCurve",
    curveConfidence(support)
  )
}

function newPlayerMixEstimate(
  input: RetentionInput,
  benchmark: RetentionBenchmark
): RetentionEstimate | null {
  const dau = input.dau
  const newPlayersPerDay = input.newPlayersPerDay
  if (dau === null || newPlayersPerDay === null || newPlayersPerDay <= 0) {
    return null
  }
  if (input.ageDays === null || input.ageDays < MIX_MIN_AGE_DAYS) return null
  if (!MIX_TREND_ALLOWED[input.trajectory.trendDirection]) return null

  const dauPerNewPlayer = dau.estimate / newPlayersPerDay
  if (
    dauPerNewPlayer < MIX_MIN_DAU_PER_NEW_PLAYER ||
    dauPerNewPlayer > MIX_MAX_DAU_PER_NEW_PLAYER
  ) {
    return null
  }

  const baseCurve = benchmarkCurve(
    benchmark,
    Math.min(Math.round(input.ageDays), MIX_MAX_HORIZON_DAYS)
  )
  const fit = bestStrengthFit((strength) => {
    let modelled = 0
    for (const value of baseCurve) modelled += value ** strength
    return Math.abs(Math.log(modelled / dauPerNewPlayer))
  })
  return buildEstimate(
    shrinkStrength(fit.strength, MIX_BENCHMARK_WEIGHT[dau.confidence]),
    benchmark,
    "newPlayerMix",
    dau.confidence === "low" ? "low" : "medium"
  )
}

function weeklyRhythmCorrelation(
  visitsDeltas: readonly DailyVisitsDelta[]
): number | null {
  if (visitsDeltas.length < RHYTHM_MIN_DAYS) return null
  const byDay = new Map<number, number>()
  for (const delta of visitsDeltas) byDay.set(delta.dayStart, delta.visits)
  const days = [...byDay.keys()].toSorted((left, right) => left - right)
  const firstDay = days[0]
  const lastDay = days.at(-1)
  if (firstDay === undefined || lastDay === undefined) return null
  const spanDays = Math.round((lastDay - firstDay) / DAY_MS) + 1
  if (spanDays < RHYTHM_MIN_DAYS) return null
  if (1 - byDay.size / spanDays > RHYTHM_MAX_MISSING_FRACTION) return null

  const mean = average([...byDay.values()])
  const series: number[] = []
  for (let dayTs = firstDay; dayTs <= lastDay; dayTs += DAY_MS) {
    series.push(byDay.get(dayTs) ?? mean)
  }
  return lagCorrelation(series, RHYTHM_LAG_DAYS)
}

function peakConsistencySignal(
  trajectory: CcuTrajectorySignals
): WeightedSignal | null {
  if (trajectory.daysObserved < CONSISTENCY_MIN_DAYS) return null
  if (trajectory.medianDailyPeak <= 0) return null
  const consistency = trajectory.floorDailyPeak / trajectory.medianDailyPeak
  return {
    weight:
      CONSISTENCY_WEIGHT *
      clampUnit(trajectory.daysObserved / CONSISTENCY_FULL_DAYS),
    points: ratioPoints(
      consistency / NEUTRAL_PEAK_CONSISTENCY,
      PEAK_CONSISTENCY_SPAN
    ),
  }
}

function trendSignal(trajectory: CcuTrajectorySignals): WeightedSignal | null {
  if (trajectory.trendDirection === "unknown") return null
  return {
    weight: TREND_WEIGHT,
    points: TREND_RETENTION_POINTS[trajectory.trendDirection],
  }
}

function rhythmSignal(input: RetentionInput): WeightedSignal | null {
  const correlation = weeklyRhythmCorrelation(input.visitsDeltas)
  if (correlation === null) return null
  const scaled = Math.min(
    1,
    Math.max(
      -1,
      (correlation - RHYTHM_NEUTRAL_CORRELATION) / RHYTHM_CORRELATION_SPAN
    )
  )
  return {
    weight: RHYTHM_WEIGHT,
    points: NEUTRAL_POINTS + NEUTRAL_POINTS * scaled,
  }
}

function bookmarkSignal(input: RetentionInput): WeightedSignal | null {
  const favoritesPerDay = input.favoritesPerDay30d
  const visitsPerDay = input.visitsPerDay30d
  if (favoritesPerDay === null || visitsPerDay === null) return null
  if (favoritesPerDay <= 0 || visitsPerDay <= 0) return null
  return {
    weight: BOOKMARK_WEIGHT,
    points: bookmarkPoints(favoritesPerDay / visitsPerDay),
  }
}

function groupGrowthSignal(input: RetentionInput): WeightedSignal | null {
  const growthPerDay = input.groupMemberGrowthPerDay
  if (growthPerDay === null || growthPerDay === 0) return null
  return {
    weight: GROUP_GROWTH_WEIGHT,
    points: growthPerDay > 0 ? GROUP_GROWTH_POINTS : GROUP_SHRINK_POINTS,
  }
}

function signalsEstimate(
  input: RetentionInput,
  benchmark: RetentionBenchmark
): RetentionEstimate {
  const signals = [
    peakConsistencySignal(input.trajectory),
    trendSignal(input.trajectory),
    rhythmSignal(input),
    bookmarkSignal(input),
    groupGrowthSignal(input),
  ]
  const points = blendSignals(signals, SIGNAL_PRIOR_WEIGHT)
  const strength =
    BENCHMARK_STRENGTH -
    ((points - NEUTRAL_POINTS) / NEUTRAL_POINTS) * SIGNAL_STRENGTH_SPAN
  return buildEstimate(
    strength,
    benchmark,
    "signals",
    signalWeight(signals) >= SIGNALS_MEDIUM_WEIGHT ? "medium" : "low"
  )
}

export function estimateRetention(
  input: RetentionInput
): RetentionEstimate | null {
  const hasHistory =
    input.trajectory.daysObserved >= MIN_SIGNAL_DAYS ||
    input.visitsDeltas.length >= MIN_SIGNAL_DAYS
  if (!hasHistory) return null

  const profile = genreProfileFor(input.genre)
  return (
    curveEstimate(input, profile.retention, profile.sessionsPerUserPerDay) ??
    newPlayerMixEstimate(input, profile.retention) ??
    signalsEstimate(input, profile.retention)
  )
}
