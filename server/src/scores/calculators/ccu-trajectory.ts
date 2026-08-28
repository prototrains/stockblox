import { median } from "@server/core/statistics"
import {
  forEachDaySlice,
  type CcuSegment,
} from "@server/scores/calculators/ccu-segments"
import { DAY_MS } from "@shared/time"

const WEEK_MS = 7 * DAY_MS

export const CCU_TRAJECTORY_WINDOW_MS = 180 * DAY_MS

const RECENT_WINDOW_MS = WEEK_MS
const PRIOR_WINDOW_MS = 4 * WEEK_MS

const TREND_NOISE_FLOOR_CCU = 3
const TREND_MIN_RECENT_DAYS = 4
const TREND_MIN_PRIOR_DAYS = 5
const TREND_FULL_PRIOR_DAYS = 14
const TREND_SURGE_LIFT = 1.5
const TREND_RISE_LIFT = 1.12
const TREND_DECLINE_LIFT = 0.89
const TREND_COLLAPSE_LIFT = 0.67

const DRIFT_WEEKS = 8
const DRIFT_MIN_WEEKS = 5
const DRIFT_MIN_DAYS_PER_WEEK = 3
const DRIFT_FLAT_PER_WEEK = 0.025

const FLOOR_PERCENTILE = 0.25
const MEDIAN_PERCENTILE = 0.5

export type CcuTrendDirection =
  | "surging"
  | "rising"
  | "flat"
  | "declining"
  | "collapsing"
  | "unknown"

const TREND_LADDER = [
  "collapsing",
  "declining",
  "flat",
  "rising",
  "surging",
] as const satisfies readonly CcuTrendDirection[]

const FLAT_LADDER_INDEX = 2

const LONGEVITY_TREND_POINTS: Record<CcuTrendDirection, number> = {
  surging: 1,
  rising: 1,
  flat: 0,
  declining: -1,
  collapsing: -2,
  unknown: 0,
}

const LONGEVITY_FLOOR_TIERS: readonly {
  minDaysObserved: number
  minFloorRatio: number
}[] = [
  { minDaysObserved: 14, minFloorRatio: 0.35 },
  { minDaysObserved: 30, minFloorRatio: 0.35 },
  { minDaysObserved: 60, minFloorRatio: 0.3 },
  { minDaysObserved: 90, minFloorRatio: 0.25 },
]

export interface CcuTrajectorySignals {
  daysObserved: number
  peakInWindow: number
  medianDailyPeak: number
  floorDailyPeak: number
  floorToCurrentRatio: number
  recentDailyPeak: number
  priorDailyPeak: number
  trendDirection: CcuTrendDirection
  trendChangePct: number | null
}

const EMPTY_CCU_TRAJECTORY: CcuTrajectorySignals = {
  daysObserved: 0,
  peakInWindow: 0,
  medianDailyPeak: 0,
  floorDailyPeak: 0,
  floorToCurrentRatio: 0,
  recentDailyPeak: 0,
  priorDailyPeak: 0,
  trendDirection: "unknown",
  trendChangePct: null,
}

type DayPeakEntry = readonly [dayStart: number, peak: number]

interface WindowLevel {
  medianPeak: number
  dayCount: number
}

interface WeeklyLevel {
  weekPosition: number
  logLevel: number
}

function dailyPeakEntries(
  segments: readonly CcuSegment[],
  windowStart: number,
  now: number
): DayPeakEntry[] {
  const byDay = new Map<number, number>()
  forEachDaySlice(segments, windowStart, now, (dayStart, ccu) => {
    if (ccu > (byDay.get(dayStart) ?? 0)) byDay.set(dayStart, ccu)
  })
  return [...byDay.entries()].toSorted((left, right) => left[0] - right[0])
}

function percentile(
  sortedAscending: readonly number[],
  fraction: number
): number {
  if (sortedAscending.length === 0) return 0
  const index = Math.floor((sortedAscending.length - 1) * fraction)
  return sortedAscending[index] ?? 0
}

function windowLevel(
  orderedEntries: readonly DayPeakEntry[],
  fromTs: number,
  untilTs: number
): WindowLevel {
  const peaks: number[] = []
  for (const [dayStart, peak] of orderedEntries) {
    if (dayStart >= fromTs && dayStart < untilTs) peaks.push(peak)
  }
  return { medianPeak: median(peaks) ?? 0, dayCount: peaks.length }
}

function withNoiseFloor(level: number): number {
  return level + TREND_NOISE_FLOOR_CCU
}

function weeklyLevels(
  orderedEntries: readonly DayPeakEntry[],
  now: number
): WeeklyLevel[] {
  const levels: WeeklyLevel[] = []
  for (let weeksBack = DRIFT_WEEKS; weeksBack >= 1; weeksBack -= 1) {
    const untilTs = now - (weeksBack - 1) * WEEK_MS
    const level = windowLevel(orderedEntries, untilTs - WEEK_MS, untilTs)
    if (level.dayCount < DRIFT_MIN_DAYS_PER_WEEK) continue
    levels.push({
      weekPosition: DRIFT_WEEKS - weeksBack,
      logLevel: Math.log(withNoiseFloor(level.medianPeak)),
    })
  }
  return levels
}

function weeklyDriftPerWeek(
  orderedEntries: readonly DayPeakEntry[],
  now: number
): number | null {
  const levels = weeklyLevels(orderedEntries, now)
  if (levels.length < DRIFT_MIN_WEEKS) return null
  const slopes: number[] = []
  for (const [olderIndex, older] of levels.entries()) {
    for (const newer of levels.slice(olderIndex + 1)) {
      const weekSpan = newer.weekPosition - older.weekPosition
      if (weekSpan <= 0) continue
      slopes.push((newer.logLevel - older.logLevel) / weekSpan)
    }
  }
  const slope = median(slopes)
  if (slope === null) return null
  return Math.exp(slope) - 1
}

function liftStep(lift: number, thinPrior: boolean): number {
  if (lift >= TREND_SURGE_LIFT) return thinPrior ? 1 : 2
  if (lift <= TREND_COLLAPSE_LIFT) return thinPrior ? -1 : -2
  if (thinPrior) return 0
  if (lift >= TREND_RISE_LIFT) return 1
  if (lift <= TREND_DECLINE_LIFT) return -1
  return 0
}

function driftStep(driftPerWeek: number | null): number {
  if (driftPerWeek === null) return 0
  if (driftPerWeek >= DRIFT_FLAT_PER_WEEK) return 1
  if (driftPerWeek <= -DRIFT_FLAT_PER_WEEK) return -1
  return 0
}

function trendStep(lift: number, thinPrior: boolean, drift: number): number {
  const step = liftStep(lift, thinPrior)
  if (step === 0) {
    return drift !== 0 && Math.sign(lift - 1) === drift ? drift : 0
  }
  if (Math.abs(step) === 2 && drift !== 0 && Math.sign(step) !== drift) {
    return Math.sign(step)
  }
  return step
}

export function computeCcuTrajectory(
  segments: readonly CcuSegment[],
  currentCcu: number,
  now: number
): CcuTrajectorySignals {
  const orderedEntries = dailyPeakEntries(
    segments,
    now - CCU_TRAJECTORY_WINDOW_MS,
    now
  )
  if (orderedEntries.length === 0) return EMPTY_CCU_TRAJECTORY

  const sortedPeaks = orderedEntries
    .map(([, peak]) => peak)
    .toSorted((left, right) => left - right)
  const floorDailyPeak = percentile(sortedPeaks, FLOOR_PERCENTILE)

  const recentWindowStart = now - RECENT_WINDOW_MS
  const recent = windowLevel(orderedEntries, recentWindowStart, now)
  const prior = windowLevel(
    orderedEntries,
    recentWindowStart - PRIOR_WINDOW_MS,
    recentWindowStart
  )

  const trendKnown =
    recent.dayCount >= TREND_MIN_RECENT_DAYS &&
    prior.dayCount >= TREND_MIN_PRIOR_DAYS
  const lift =
    withNoiseFloor(recent.medianPeak) / withNoiseFloor(prior.medianPeak)
  const step = trendKnown
    ? trendStep(
        lift,
        prior.dayCount < TREND_FULL_PRIOR_DAYS,
        driftStep(weeklyDriftPerWeek(orderedEntries, now))
      )
    : 0

  return {
    daysObserved: orderedEntries.length,
    peakInWindow: sortedPeaks.at(-1) ?? 0,
    medianDailyPeak: percentile(sortedPeaks, MEDIAN_PERCENTILE),
    floorDailyPeak,
    floorToCurrentRatio: floorDailyPeak / Math.max(currentCcu, 1),
    recentDailyPeak: recent.medianPeak,
    priorDailyPeak: prior.medianPeak,
    trendDirection: trendKnown
      ? (TREND_LADDER[FLAT_LADDER_INDEX + step] ?? "flat")
      : "unknown",
    trendChangePct: trendKnown ? Math.round((lift - 1) * 100) : null,
  }
}

export function ccuTrajectoryLongevityPoints(
  trajectory: CcuTrajectorySignals
): number {
  if (trajectory.daysObserved === 0) return 0
  let points = LONGEVITY_TREND_POINTS[trajectory.trendDirection]
  for (const tier of LONGEVITY_FLOOR_TIERS) {
    if (
      trajectory.daysObserved >= tier.minDaysObserved &&
      trajectory.floorToCurrentRatio >= tier.minFloorRatio
    ) {
      points += 1
    }
  }
  return points
}
