import { DAY_MS } from "@shared/time"

const SNAPSHOT_WINDOW_MS = 36 * DAY_MS
const SHORT_RATE_WINDOW_MS = 7 * DAY_MS
const LONG_RATE_WINDOW_MS = 30 * DAY_MS
const FAVORITES_RATE_WINDOW_MS = 30 * DAY_MS
const MAX_SNAPSHOT_GAP_DAYS = 3
const MIN_FAVORITES_SPAN_DAYS = 3

interface DailySnapshotRow {
  dayTs: number
  visits: number
  favoritedCount: number
}

export interface DailyVisitsDelta {
  dayStart: number
  visits: number
}

interface DailySnapshotSignals {
  visitsDeltas: DailyVisitsDelta[]
  visitsPerDay7d: number | null
  visitsPerDay30d: number | null
  visitsGrowthPct: number | null
  favoritesPerDay30d: number | null
}

function visitsDeltasFrom(
  snapshots: readonly DailySnapshotRow[]
): DailyVisitsDelta[] {
  const deltas: DailyVisitsDelta[] = []
  let previous: DailySnapshotRow | undefined
  for (const current of snapshots) {
    if (previous !== undefined) {
      const gapDays = (current.dayTs - previous.dayTs) / DAY_MS
      const visitsDelta = current.visits - previous.visits
      if (gapDays > 0 && gapDays <= MAX_SNAPSHOT_GAP_DAYS && visitsDelta > 0) {
        deltas.push({
          dayStart: current.dayTs - DAY_MS,
          visits: visitsDelta / gapDays,
        })
      }
    }
    previous = current
  }
  return deltas
}

function averageVisitsRate(
  deltas: readonly DailyVisitsDelta[],
  windowStart: number
): number | null {
  let total = 0
  let dayCount = 0
  for (const delta of deltas) {
    if (delta.dayStart < windowStart) continue
    total += delta.visits
    dayCount += 1
  }
  if (dayCount === 0) return null
  return Math.round(total / dayCount)
}

function favoritesPerDayFrom(
  snapshots: readonly DailySnapshotRow[],
  now: number
): number | null {
  const window = snapshots.filter(
    (snapshot) => snapshot.dayTs >= now - FAVORITES_RATE_WINDOW_MS
  )
  const earliest = window[0]
  const latest = window.at(-1)
  if (earliest === undefined || latest === undefined) return null
  const spanDays = (latest.dayTs - earliest.dayTs) / DAY_MS
  if (spanDays < MIN_FAVORITES_SPAN_DAYS) return null
  return Math.round(
    (latest.favoritedCount - earliest.favoritedCount) / spanDays
  )
}

export function deriveDailySnapshotSignals(
  snapshots: readonly DailySnapshotRow[],
  now: number
): DailySnapshotSignals {
  const visitsDeltas = visitsDeltasFrom(
    snapshots.filter((snapshot) => snapshot.dayTs >= now - SNAPSHOT_WINDOW_MS)
  )
  const visitsPerDay7d = averageVisitsRate(
    visitsDeltas,
    now - SHORT_RATE_WINDOW_MS
  )
  const visitsPerDay30d = averageVisitsRate(
    visitsDeltas,
    now - LONG_RATE_WINDOW_MS
  )
  return {
    visitsDeltas,
    visitsPerDay7d,
    visitsPerDay30d,
    visitsGrowthPct:
      visitsPerDay7d !== null && visitsPerDay30d !== null && visitsPerDay30d > 0
        ? Math.round((visitsPerDay7d / visitsPerDay30d - 1) * 100)
        : null,
    favoritesPerDay30d: favoritesPerDayFrom(snapshots, now),
  }
}
