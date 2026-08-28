import { DAY_MS } from "@shared/time"

export const DAYS_PER_MONTH = 30

const ASSUMED_AGE_MONTHS = 24
const DAYS_PER_YEAR = 365
const SUSPECT_STALE_DAYS = 300
const YEAR_CORRECTION_MAX_DAYS = 120

function daysBetween(later: number, earlier: number): number {
  return Math.max(0, Math.floor((later - earlier) / DAY_MS))
}

export function ageDaysOf(
  createdAt: number | null,
  now: number
): number | null {
  if (createdAt === null) return null
  return daysBetween(now, createdAt)
}

export function ageMonthsOf(createdAt: number | null, now: number): number {
  const ageDays = ageDaysOf(createdAt, now)
  if (ageDays === null) return ASSUMED_AGE_MONTHS
  return Math.max(1, ageDays / DAYS_PER_MONTH)
}

export function daysSinceUpdateOf(
  updatedAt: number | null,
  createdAt: number | null,
  now: number
): number | null {
  const anchor = updatedAt ?? createdAt
  if (anchor === null) return null
  const days = daysBetween(now, anchor)
  if (days < SUSPECT_STALE_DAYS) return days
  const correctedDays = daysBetween(now, anchor + DAYS_PER_YEAR * DAY_MS)
  if (correctedDays < days && correctedDays <= YEAR_CORRECTION_MAX_DAYS) {
    return correctedDays
  }
  return days
}
