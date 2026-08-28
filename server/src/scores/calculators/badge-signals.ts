import { median } from "@server/core/statistics"
import { DAY_MS } from "@shared/time"

const FARM_BADGE_COUNT = 80
const JOIN_BADGE_MIN_WIN_RATE = 30
const IMPLIED_DAU_MIN_WIN_RATE = 3
const MAX_DELTA_GAP_DAYS = 3
const RECENT_WINDOW_MS = 7 * DAY_MS
const PERCENT_SCALE = 100

interface BadgeCatalogRow {
  badgeId: number
  enabled: boolean
}

interface BadgeSampleRow {
  badgeId: number
  dayTs: number
  awardedCount: number
  pastDayAwardedCount: number
  winRatePercentage: number
}

export interface BadgeDailyPoint {
  dayTs: number
  value: number
}

export interface BadgeDerivedSignals {
  badgeCount: number
  farmSuspected: boolean
  sampleDays: number
  newPlayersPerDay: number | null
  newPlayersSeries: BadgeDailyPoint[]
  impliedDau: number | null
}

const EMPTY_BADGE_SIGNALS: BadgeDerivedSignals = {
  badgeCount: 0,
  farmSuspected: false,
  sampleDays: 0,
  newPlayersPerDay: null,
  newPlayersSeries: [],
  impliedDau: null,
}

interface BadgeSeries {
  enabled: boolean
  latestWinRate: number
  dailyAwards: BadgeDailyPoint[]
}

function dailyAwardRate(
  previous: BadgeSampleRow,
  current: BadgeSampleRow
): number | null {
  const gapDays = (current.dayTs - previous.dayTs) / DAY_MS
  const awarded = current.awardedCount - previous.awardedCount
  if (gapDays <= 0 || gapDays > MAX_DELTA_GAP_DAYS || awarded < 0) return null
  return awarded / gapDays
}

function dailyAwardsFor(samples: readonly BadgeSampleRow[]): BadgeDailyPoint[] {
  const points: BadgeDailyPoint[] = []
  let previous: BadgeSampleRow | undefined
  for (const current of samples) {
    const rate =
      previous === undefined ? null : dailyAwardRate(previous, current)
    points.push({
      dayTs: current.dayTs,
      value: rate ?? current.pastDayAwardedCount,
    })
    previous = current
  }
  return points
}

function buildBadgeSeries(
  catalog: readonly BadgeCatalogRow[],
  samples: readonly BadgeSampleRow[]
): BadgeSeries[] {
  const enabledByBadgeId = new Map<number, boolean>()
  for (const row of catalog) enabledByBadgeId.set(row.badgeId, row.enabled)

  const samplesByBadgeId = new Map<number, BadgeSampleRow[]>()
  for (const sample of samples) {
    const existing = samplesByBadgeId.get(sample.badgeId)
    if (existing === undefined) {
      samplesByBadgeId.set(sample.badgeId, [sample])
    } else {
      existing.push(sample)
    }
  }

  const series: BadgeSeries[] = []
  for (const [badgeId, badgeSamples] of samplesByBadgeId) {
    badgeSamples.sort((left, right) => left.dayTs - right.dayTs)
    const latest = badgeSamples.at(-1)
    if (latest === undefined) continue
    series.push({
      enabled: enabledByBadgeId.get(badgeId) ?? true,
      latestWinRate: latest.winRatePercentage,
      dailyAwards: dailyAwardsFor(badgeSamples),
    })
  }
  return series
}

function recentMedian(
  points: readonly BadgeDailyPoint[],
  windowStart: number
): number | null {
  const values: number[] = []
  for (const point of points) {
    if (point.dayTs >= windowStart) values.push(point.value)
  }
  return median(values)
}

function joinBadgeOf(series: readonly BadgeSeries[]): BadgeSeries | null {
  let joinBadge: BadgeSeries | null = null
  for (const entry of series) {
    if (!entry.enabled) continue
    if (entry.latestWinRate < JOIN_BADGE_MIN_WIN_RATE) continue
    if (joinBadge === null || entry.latestWinRate > joinBadge.latestWinRate) {
      joinBadge = entry
    }
  }
  return joinBadge
}

function impliedDauOf(
  series: readonly BadgeSeries[],
  windowStart: number
): number | null {
  const candidates: number[] = []
  for (const entry of series) {
    if (!entry.enabled) continue
    if (entry.latestWinRate < IMPLIED_DAU_MIN_WIN_RATE) continue
    const awardsPerDay = recentMedian(entry.dailyAwards, windowStart)
    if (awardsPerDay === null || awardsPerDay <= 0) continue
    candidates.push(awardsPerDay / (entry.latestWinRate / PERCENT_SCALE))
  }
  const candidateMedian = median(candidates)
  return candidateMedian === null ? null : Math.round(candidateMedian)
}

function newPlayersSeriesOf(joinBadge: BadgeSeries): BadgeDailyPoint[] {
  const winRateFraction =
    Math.min(
      PERCENT_SCALE,
      Math.max(JOIN_BADGE_MIN_WIN_RATE, joinBadge.latestWinRate)
    ) / PERCENT_SCALE
  return joinBadge.dailyAwards.map((point) => ({
    dayTs: point.dayTs,
    value: point.value / winRateFraction,
  }))
}

export function deriveBadgeSignals(
  catalog: readonly BadgeCatalogRow[],
  samples: readonly BadgeSampleRow[],
  now: number
): BadgeDerivedSignals {
  if (catalog.length === 0) return EMPTY_BADGE_SIGNALS

  const series = buildBadgeSeries(catalog, samples)
  const windowStart = now - RECENT_WINDOW_MS
  const farmSuspected = catalog.length >= FARM_BADGE_COUNT
  const joinBadge = farmSuspected ? null : joinBadgeOf(series)
  const newPlayersSeries =
    joinBadge === null ? [] : newPlayersSeriesOf(joinBadge)
  const newPlayersMedian = recentMedian(newPlayersSeries, windowStart)

  return {
    badgeCount: catalog.length,
    farmSuspected,
    sampleDays: new Set(samples.map((sample) => sample.dayTs)).size,
    newPlayersPerDay:
      newPlayersMedian === null ? null : Math.round(newPlayersMedian),
    newPlayersSeries,
    impliedDau: farmSuspected ? null : impliedDauOf(series, windowStart),
  }
}
