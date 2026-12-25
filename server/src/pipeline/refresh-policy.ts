import type { RefreshTier } from "@server/db/schema/discovered-ids"
import { DAY_MS, HOUR_MS } from "@shared/time"

const REFRESH_CONCERNS = [
  "info",
  "votes",
  "icon",
  "banner",
  "monetization",
] as const

export type RefreshConcern = (typeof REFRESH_CONCERNS)[number]

export const HOT_CCU_THRESHOLD = 100
export const CCU_WINDOW_MS = 48 * HOUR_MS
export const PURGE_MIN_MISSING_STREAK = 3
export const PURGE_MIN_MISSING_AGE_MS = DAY_MS
export const SAMPLED_INFO_MAX_AGE_MS = 12 * HOUR_MS

const DEFAULT_TIER: RefreshTier = "normal"
const JITTER_RATIO = 0.1
const MISSING_RETRY_MS = 12 * HOUR_MS

const CONCERN_INTERVALS_MS = {
  info: { hot: HOUR_MS, normal: 6 * HOUR_MS, cold: 120 * HOUR_MS },
  votes: { hot: 3 * HOUR_MS, normal: 12 * HOUR_MS, cold: 120 * HOUR_MS },
  icon: { hot: 7 * DAY_MS, normal: 14 * DAY_MS, cold: 30 * DAY_MS },
  banner: { hot: 7 * DAY_MS, normal: 14 * DAY_MS, cold: 30 * DAY_MS },
  monetization: { hot: 7 * DAY_MS, normal: 14 * DAY_MS, cold: 30 * DAY_MS },
} satisfies Record<RefreshConcern, Record<RefreshTier, number>>

const CONCERN_RETRY_MS = {
  info: HOUR_MS,
  votes: HOUR_MS,
  icon: 6 * HOUR_MS,
  banner: 6 * HOUR_MS,
  monetization: 6 * HOUR_MS,
} satisfies Record<RefreshConcern, number>

function withJitter(intervalMs: number): number {
  return Math.round(intervalMs * (1 + (Math.random() * 2 - 1) * JITTER_RATIO))
}

export function tierForCcu(recentPeakCcu: number): RefreshTier {
  if (recentPeakCcu >= HOT_CCU_THRESHOLD) return "hot"
  if (recentPeakCcu >= 1) return "normal"
  return "cold"
}

export function nextDueAt(
  concern: RefreshConcern,
  tier: RefreshTier | null,
  now: number
): number {
  return now + withJitter(CONCERN_INTERVALS_MS[concern][tier ?? DEFAULT_TIER])
}

export function retryDueAt(concern: RefreshConcern, now: number): number {
  return now + withJitter(CONCERN_RETRY_MS[concern])
}

export function missingRetryDueAt(now: number): number {
  return now + withJitter(MISSING_RETRY_MS)
}
