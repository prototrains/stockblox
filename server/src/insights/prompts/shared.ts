import type { games } from "@server/db/schema/games"
import type {
  LiveGameSignals,
  MonetizationSnapshot,
} from "@server/roblox/signals"
import type { ScoreResult } from "@server/scores/engine"
import { INVESTMENT_RATINGS, type InvestmentRating } from "@shared/insights"
import { DAY_MS } from "@shared/time"

const MONTH_MS = 30 * DAY_MS

const DEVEX_USD_PER_ROBUX = 0.0038
const US_ADULT_USD_PER_ROBUX = 0.0054
const CREATOR_REVENUE_SHARE = 0.7

const creatorSharePercent = Math.round(CREATOR_REVENUE_SHARE * 100)
const platformCutPercent = 100 - creatorSharePercent
const earnedRobuxPerUsd = Math.round(1 / DEVEX_USD_PER_ROBUX)
const grossRobuxPerUsd = Math.round(
  1 / (DEVEX_USD_PER_ROBUX * CREATOR_REVENUE_SHARE)
)

export const PLATFORM_CUT_PHRASE = `~${platformCutPercent}%`

export const DEVEX_ECONOMICS_FACT = `DevEx pays $${DEVEX_USD_PER_ROBUX} per earned Robux (raised from $0.0035 in September 2025). Spend by US 18+ players converts at $${US_ADULT_USD_PER_ROBUX} per Robux (since June 2026), so games skewing older earn meaningfully more per Robux. Creators keep ~${creatorSharePercent}% of a Robux sale price. At the standard rate, $1 of creator USD ~= ${earnedRobuxPerUsd} earned Robux ~= ${grossRobuxPerUsd} Robux of gross sale price.`

export const DEVEX_CONVERSION_FORMULA = `creator USD ~= gross sale Robux x ${CREATOR_REVENUE_SHARE} x $${DEVEX_USD_PER_ROBUX}`

export const MONETIZATION_LEVERS_FACT = `in-game subscriptions (recurring, priced in Robux or local currency), paid access in local currency (50-70% revenue share), Price Optimization (median +4% uplift), Regional Pricing (measured spend lifts of 17-52% in emerging markets), Rewarded Video ads, and the License Manager for building on licensed IP.`

export const DISCOVERY_ALGORITHM_FACT = `the June 2026 Recommended For You algorithm weights 28-day retention (day 1, day 2-7, day 8-28 signals) and quick return visits over raw session length, and suppresses clickbait. Games with a stable CCU floor and strong D8-D28 retention compound free traffic; stale games decay.`

export const AUDIENCE_FACT = `130M+ daily active users; the majority of engagement now comes from users 13+, and the 18+ cohort is the fastest-growing, spending ~40% more per session.`

function ratingWords(rating: InvestmentRating): string {
  return rating
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export const INVESTMENT_RATING_OPTIONS =
  INVESTMENT_RATINGS.map(ratingWords).join("|")

export type GameRow = typeof games.$inferSelect

type MonetizationItem = MonetizationSnapshot["gamePasses"][number]

export type PricedItem = Pick<MonetizationItem, "name" | "priceRobux">

export function truncateDescription(
  description: string | null,
  maxChars: number
): string | null {
  if (description === null) return null
  const trimmed = description.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length <= maxChars) return trimmed
  return `${trimmed.slice(0, maxChars)}...`
}

export function ageMonthsFrom(createdAtMs: number | null): number {
  if (createdAtMs === null) return 0
  return Math.max(1, Math.round((Date.now() - createdAtMs) / MONTH_MS))
}

export function pricedItemsFor(
  items: readonly MonetizationItem[],
  maxItems: number
): PricedItem[] {
  return items
    .slice(0, maxItems)
    .map((item) => ({ name: item.name, priceRobux: item.priceRobux }))
}

export function creatorFor(game: GameRow, liveSignals: LiveGameSignals) {
  return {
    name: game.creatorName,
    type: game.creatorType,
    verified: game.creatorVerified,
    groupMemberCount: liveSignals.groupMemberCount,
  }
}

export function trendsFor(score: ScoreResult) {
  return {
    visitsPerDay7d: score.visitsPerDay7d,
    visitsPerDay30d: score.visitsPerDay30d,
    visitsGrowthPct: score.visitsGrowthPct,
    favoritesPerDay30d: score.favoritesPerDay30d,
    ccuDaysObserved: score.ccuDaysObserved,
    ccuTrendDirection: score.ccuTrendDirection,
    medianDailyPeakCcu: score.medianDailyPeakCcu,
    floorDailyPeakCcu: score.floorDailyPeakCcu,
    peakCcuInWindow: score.peakCcuInWindow,
  }
}

export function engagementFor(score: ScoreResult) {
  return {
    estimatedSessionMinutes: score.estimatedSessionMinutes,
    daysSinceUpdate: score.daysSinceUpdate ?? 0,
  }
}

export function livePresenceFor(liveSignals: LiveGameSignals) {
  const newestBadgeCreatedAtMs =
    liveSignals.badges?.newestBadgeCreatedAtMs ?? null
  return {
    serverFillPct: liveSignals.servers?.averageFillPct ?? null,
    sampledServers: liveSignals.servers?.sampledServers ?? null,
    badgeCount: liveSignals.badges?.badgeCount ?? null,
    badgeAwardsPastDay: liveSignals.badges?.badgeAwardsPastDay ?? null,
    newestBadgeCreatedAt:
      newestBadgeCreatedAtMs === null
        ? null
        : new Date(newestBadgeCreatedAtMs).toISOString(),
    socialLinks:
      liveSignals.socialLinks?.map((link) => ({
        type: link.type,
        url: link.url,
      })) ?? null,
  }
}
