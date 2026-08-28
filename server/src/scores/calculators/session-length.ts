import { weightedMedian, type WeightedValue } from "@server/core/statistics"
import {
  forEachDaySlice,
  type CcuSegment,
} from "@server/scores/calculators/ccu-segments"
import type { DailyVisitsDelta } from "@server/scores/calculators/daily-snapshots"
import { genreProfileFor } from "@server/scores/calculators/genre-profile"
import { DAY_MS, HOUR_MS, MINUTE_MS, MINUTES_PER_DAY } from "@shared/time"

const SESSION_WINDOW_MS = 30 * DAY_MS
const MIN_DAY_COVERAGE_MS = 2 * HOUR_MS
const MIN_TOTAL_COVERAGE_MS = 12 * HOUR_MS
const SESSION_MIN = 4
const SESSION_MAX = 30
const VISITS_PER_CCU_PER_DAY_MIN = 6
const VISITS_PER_CCU_PER_DAY_MAX = 180

const WEEKEND_LIFT_HIGH = 1.22
const WEEKEND_LIFT_LOW = 0.82
const HIGH_WEEKEND_SESSION_FACTOR = 0.92
const LOW_WEEKEND_SESSION_FACTOR = 1.04

const FULL_COVERAGE_DAYS = 7
const PARTIAL_COVERAGE_DAYS = 3
const FULL_COVERAGE_CONFIDENCE = 1
const PARTIAL_COVERAGE_CONFIDENCE = 0.8
const LOW_COVERAGE_CONFIDENCE = 0.6
const VISITS_BACKED_DAYS_HIGH = 5
const VISITS_BACKED_DAYS_LOW = 2
const VISITS_BACKED_BOOST_HIGH = 0.15
const VISITS_BACKED_BOOST_LOW = 0.08
const VISITS_BACKED_DAY_WEIGHT = 2
const FALLBACK_FORMULA_WEIGHT = 0.4

interface SessionEstimateContext {
  genre: string
  currentCcu: number
  lifetimeVisitsPerDay: number
  dailyVisitsDeltas: readonly DailyVisitsDelta[]
}

interface DayAggregate {
  dayStart: number
  playerMinutes: number
  coverageMs: number
  isWeekend: boolean
}

interface WeekendSplit {
  weekdayPlayerMinutes: number
  weekdayCoverageMs: number
  weekendPlayerMinutes: number
  weekendCoverageMs: number
}

function isUtcWeekend(dayStartMs: number): boolean {
  const weekday = new Date(dayStartMs).getUTCDay()
  return weekday === 0 || weekday === 6
}

function dayAggregates(
  segments: readonly CcuSegment[],
  windowStart: number,
  now: number
): DayAggregate[] {
  const byDay = new Map<number, DayAggregate>()
  forEachDaySlice(segments, windowStart, now, (dayStart, ccu, sliceMs) => {
    const playerMinutes = (ccu * sliceMs) / MINUTE_MS
    const existing = byDay.get(dayStart)
    if (existing === undefined) {
      byDay.set(dayStart, {
        dayStart,
        playerMinutes,
        coverageMs: sliceMs,
        isWeekend: isUtcWeekend(dayStart),
      })
    } else {
      existing.playerMinutes += playerMinutes
      existing.coverageMs += sliceMs
    }
  })
  return [...byDay.values()]
}

function boundedDailySessions(dailyVisits: number, averageCcu: number): number {
  const floor = averageCcu * VISITS_PER_CCU_PER_DAY_MIN
  if (dailyVisits <= 0) return Math.max(floor, 1)
  const ceiling = averageCcu * VISITS_PER_CCU_PER_DAY_MAX
  return Math.max(floor, Math.min(dailyVisits, ceiling))
}

function clampSessionMinutes(minutes: number): number {
  return Math.round(Math.min(SESSION_MAX, Math.max(SESSION_MIN, minutes)))
}

function fallbackSessionMinutes(context: SessionEstimateContext): number {
  const ccu = Math.max(0, context.currentCcu)
  if (ccu <= 0) return 0
  const sessions = boundedDailySessions(context.lifetimeVisitsPerDay, ccu)
  const formulaMinutes = (ccu * MINUTES_PER_DAY) / Math.max(sessions, 1)
  const baseline = genreProfileFor(context.genre).sessionMinutes
  return clampSessionMinutes(
    formulaMinutes * FALLBACK_FORMULA_WEIGHT +
      baseline * (1 - FALLBACK_FORMULA_WEIGHT)
  )
}

function coverageConfidence(coverageDays: number): number {
  if (coverageDays >= FULL_COVERAGE_DAYS) return FULL_COVERAGE_CONFIDENCE
  if (coverageDays >= PARTIAL_COVERAGE_DAYS) return PARTIAL_COVERAGE_CONFIDENCE
  return LOW_COVERAGE_CONFIDENCE
}

function visitsConfidenceBoost(visitsBackedDays: number): number {
  if (visitsBackedDays >= VISITS_BACKED_DAYS_HIGH) {
    return VISITS_BACKED_BOOST_HIGH
  }
  if (visitsBackedDays >= VISITS_BACKED_DAYS_LOW) return VISITS_BACKED_BOOST_LOW
  return 0
}

function weekendSessionFactor(split: WeekendSplit): number {
  if (split.weekdayCoverageMs <= 0 || split.weekendCoverageMs <= 0) return 1
  const weekdayCcu =
    split.weekdayPlayerMinutes / (split.weekdayCoverageMs / MINUTE_MS)
  const weekendCcu =
    split.weekendPlayerMinutes / (split.weekendCoverageMs / MINUTE_MS)
  if (weekdayCcu <= 0 || weekendCcu <= 0) return 1
  const weekendLift = weekendCcu / weekdayCcu
  if (weekendLift >= WEEKEND_LIFT_HIGH) return HIGH_WEEKEND_SESSION_FACTOR
  if (weekendLift <= WEEKEND_LIFT_LOW) return LOW_WEEKEND_SESSION_FACTOR
  return 1
}

export function estimateSessionMinutes(
  segments: readonly CcuSegment[],
  context: SessionEstimateContext,
  now: number
): number {
  const days = dayAggregates(segments, now - SESSION_WINDOW_MS, now)
  let totalCoverageMs = 0
  for (const day of days) totalCoverageMs += day.coverageMs
  if (totalCoverageMs < MIN_TOTAL_COVERAGE_MS) {
    return fallbackSessionMinutes(context)
  }

  const visitsByDay = new Map<number, number>()
  for (const delta of context.dailyVisitsDeltas) {
    visitsByDay.set(delta.dayStart, delta.visits)
  }

  const dailyEstimates: WeightedValue[] = []
  let visitsBackedDays = 0
  const split: WeekendSplit = {
    weekdayPlayerMinutes: 0,
    weekdayCoverageMs: 0,
    weekendPlayerMinutes: 0,
    weekendCoverageMs: 0,
  }

  for (const day of days) {
    if (day.coverageMs < MIN_DAY_COVERAGE_MS) continue
    const averageCcu = day.playerMinutes / MINUTES_PER_DAY
    if (averageCcu <= 0) continue

    const observedVisits = visitsByDay.get(day.dayStart) ?? 0
    const visitsBased = observedVisits > 0
    if (visitsBased) visitsBackedDays += 1
    const sessions = boundedDailySessions(
      visitsBased ? observedVisits : context.lifetimeVisitsPerDay,
      averageCcu
    )
    dailyEstimates.push({
      weight: visitsBased
        ? day.coverageMs * VISITS_BACKED_DAY_WEIGHT
        : day.coverageMs,
      value: day.playerMinutes / Math.max(sessions, 1),
    })

    if (day.isWeekend) {
      split.weekendPlayerMinutes += day.playerMinutes
      split.weekendCoverageMs += day.coverageMs
    } else {
      split.weekdayPlayerMinutes += day.playerMinutes
      split.weekdayCoverageMs += day.coverageMs
    }
  }

  const medianSessionMinutes = weightedMedian(dailyEstimates)
  if (medianSessionMinutes === null) return fallbackSessionMinutes(context)

  const adjusted = medianSessionMinutes * weekendSessionFactor(split)
  const historyBlend = Math.min(
    1,
    coverageConfidence(dailyEstimates.length) +
      visitsConfidenceBoost(visitsBackedDays)
  )
  const baseline = genreProfileFor(context.genre).sessionMinutes
  return clampSessionMinutes(
    adjusted * historyBlend + baseline * (1 - historyBlend)
  )
}
