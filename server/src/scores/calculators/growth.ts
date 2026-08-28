import { median } from "@server/core/statistics"
import type { BadgeDailyPoint } from "@server/scores/calculators/badge-signals"
import type {
  CcuTrajectorySignals,
  CcuTrendDirection,
} from "@server/scores/calculators/ccu-trajectory"
import {
  blendSignals,
  clampPoints,
  ratioPoints,
  type WeightedSignal,
} from "@server/scores/calculators/signal-blend"
import { DAY_MS } from "@shared/time"

const PRIOR_WEIGHT = 0.6
const CCU_WEIGHT = 1.2
const VISITS_WEIGHT = 1
const NEW_PLAYERS_WEIGHT = 0.8
const FAVORITES_WEIGHT = 0.6

const CCU_LIFT_SPAN = 2
const VISITS_LIFT_SPAN = 1.6
const NEW_PLAYERS_LIFT_SPAN = 2
const FAVORITES_RATE_SPAN = 8

const MIN_CCU_DAYS = 5
const FULL_CCU_DAYS = 21
const LONG_TREND_MIN_DAYS = 30

const LONG_TREND_POINTS: Record<CcuTrendDirection, number> = {
  surging: 1,
  rising: 0.5,
  flat: 0,
  declining: -0.5,
  collapsing: -1,
  unknown: 0,
}

const RECENT_WINDOW_MS = 7 * DAY_MS
const PRIOR_WINDOW_MS = 28 * DAY_MS
const MIN_RECENT_SERIES_POINTS = 2
const MIN_PRIOR_SERIES_POINTS = 3

const DAYS_PER_YEAR = 365
const NEUTRAL_FAVORITES_GROWTH_PER_YEAR = 0.2
const MIN_FAVORITES_BASE = 500

interface GrowthInput {
  favoritedCount: number
  trajectory: CcuTrajectorySignals
  visitsPerDay7d: number | null
  visitsPerDay30d: number | null
  favoritesPerDay30d: number | null
  newPlayersSeries: readonly BadgeDailyPoint[]
  farmSuspected: boolean
}

function longTrendPoints(trajectory: CcuTrajectorySignals): number {
  if (trajectory.daysObserved < LONG_TREND_MIN_DAYS) return 0
  return LONG_TREND_POINTS[trajectory.trendDirection]
}

function ccuSignal(trajectory: CcuTrajectorySignals): WeightedSignal | null {
  if (trajectory.daysObserved < MIN_CCU_DAYS) return null
  if (trajectory.recentDailyPeak <= 0) return null
  if (trajectory.priorDailyPeak <= 0) return null
  const lift = trajectory.recentDailyPeak / trajectory.priorDailyPeak
  return {
    weight: CCU_WEIGHT * Math.min(1, trajectory.daysObserved / FULL_CCU_DAYS),
    points: clampPoints(
      ratioPoints(lift, CCU_LIFT_SPAN) + longTrendPoints(trajectory)
    ),
  }
}

function visitsSignal(input: GrowthInput): WeightedSignal | null {
  const recentRate = input.visitsPerDay7d
  const baseRate = input.visitsPerDay30d
  if (recentRate === null || baseRate === null || baseRate <= 0) return null
  return {
    weight: VISITS_WEIGHT,
    points: ratioPoints(recentRate / baseRate, VISITS_LIFT_SPAN),
  }
}

function seriesMedianBetween(
  series: readonly BadgeDailyPoint[],
  fromTs: number,
  untilTs: number,
  minimumPoints: number
): number | null {
  const values: number[] = []
  for (const point of series) {
    if (point.dayTs >= fromTs && point.dayTs < untilTs) values.push(point.value)
  }
  if (values.length < minimumPoints) return null
  return median(values)
}

function newPlayersSignal(
  input: GrowthInput,
  now: number
): WeightedSignal | null {
  if (input.farmSuspected) return null
  const recentStart = now - RECENT_WINDOW_MS
  const recent = seriesMedianBetween(
    input.newPlayersSeries,
    recentStart,
    now,
    MIN_RECENT_SERIES_POINTS
  )
  const prior = seriesMedianBetween(
    input.newPlayersSeries,
    recentStart - PRIOR_WINDOW_MS,
    recentStart,
    MIN_PRIOR_SERIES_POINTS
  )
  if (recent === null || prior === null || prior <= 0) return null
  return {
    weight: NEW_PLAYERS_WEIGHT,
    points: ratioPoints(recent / prior, NEW_PLAYERS_LIFT_SPAN),
  }
}

function favoritesSignal(input: GrowthInput): WeightedSignal | null {
  const favoritesPerDay = input.favoritesPerDay30d
  if (favoritesPerDay === null) return null
  if (input.favoritedCount < MIN_FAVORITES_BASE) return null
  const growthPerYear = (favoritesPerDay * DAYS_PER_YEAR) / input.favoritedCount
  return {
    weight: FAVORITES_WEIGHT,
    points: ratioPoints(
      growthPerYear / NEUTRAL_FAVORITES_GROWTH_PER_YEAR,
      FAVORITES_RATE_SPAN
    ),
  }
}

export function computeGrowthScore(input: GrowthInput, now: number): number {
  return blendSignals(
    [
      ccuSignal(input.trajectory),
      visitsSignal(input),
      newPlayersSignal(input, now),
      favoritesSignal(input),
    ],
    PRIOR_WEIGHT
  )
}
