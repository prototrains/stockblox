import { median } from "@server/core/statistics"
import { DAY_MS } from "@shared/time"

const FARM_BADGE_COUNT = 80
const JOIN_BADGE_MIN_WIN_RATE = 0.3
const NAMED_JOIN_BADGE_MIN_WIN_RATE = 0.05
const IMPLIED_DAU_MIN_WIN_RATE = 0.03
const MAX_WIN_RATE = 1
const MAX_DELTA_GAP_DAYS = 3
const RECENT_WINDOW_MS = 7 * DAY_MS

const JOIN_BADGE_NAME_PATTERN =
  /welcome|you\s*(?:have\s*)?(?:played|joined)|thanks\s*for\s*playing|first\s*(?:time|join|visit)|joined\s*the\s*game|played\s*the\s*game/i

const ACHIEVEMENT_NAME_PATTERN =
  /\d|win|kill|level|stage|rebirth|coin|collect|beat|defeat|complete|survive|owner|tester|ending|master|pro\b/i

interface BadgeCatalogRow {
  badgeId: number
  enabled: boolean
  name: string
  description: string | null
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
  looksLikeJoinBadge: boolean
  dailyAwards: BadgeDailyPoint[]
}

function looksLikeJoinBadge(row: BadgeCatalogRow): boolean {
  const haystack = `${row.name} ${row.description ?? ""}`
  if (!JOIN_BADGE_NAME_PATTERN.test(haystack)) return false
  return !ACHIEVEMENT_NAME_PATTERN.test(row.name)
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
  const catalogByBadgeId = new Map<number, BadgeCatalogRow>()
  for (const row of catalog) catalogByBadgeId.set(row.badgeId, row)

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
    const catalogRow = catalogByBadgeId.get(badgeId)
    series.push({
      enabled: catalogRow?.enabled ?? true,
      latestWinRate: latest.winRatePercentage,
      looksLikeJoinBadge:
        catalogRow !== undefined && looksLikeJoinBadge(catalogRow),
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

function bestByWinRate(
  series: readonly BadgeSeries[],
  minimumWinRate: number,
  namedOnly: boolean
): BadgeSeries | null {
  let best: BadgeSeries | null = null
  for (const entry of series) {
    if (!entry.enabled) continue
    if (namedOnly && !entry.looksLikeJoinBadge) continue
    if (entry.latestWinRate < minimumWinRate) continue
    if (best === null || entry.latestWinRate > best.latestWinRate) best = entry
  }
  return best
}

function joinBadgeOf(series: readonly BadgeSeries[]): BadgeSeries | null {
  const named = bestByWinRate(series, NAMED_JOIN_BADGE_MIN_WIN_RATE, true)
  if (named !== null) return named
  return bestByWinRate(series, JOIN_BADGE_MIN_WIN_RATE, false)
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
    candidates.push(awardsPerDay / entry.latestWinRate)
  }
  const candidateMedian = median(candidates)
  return candidateMedian === null ? null : Math.round(candidateMedian)
}

function newPlayersSeriesOf(joinBadge: BadgeSeries): BadgeDailyPoint[] {
  const winRateFraction = Math.min(
    MAX_WIN_RATE,
    Math.max(NAMED_JOIN_BADGE_MIN_WIN_RATE, joinBadge.latestWinRate)
  )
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
