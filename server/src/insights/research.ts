import type { games } from "@server/db/schema/games"
import {
  bestUrlToScrape,
  pageScrapeEnabled,
  scrapePage,
  type ScrapedPage,
} from "@server/insights/page-scrape"
import {
  runSearchBatch,
  sanitizeGameTitleForSearch,
  webSearchEnabled,
  type WebSearchFinding,
} from "@server/insights/web-search"
import type { ScoreResult } from "@server/scores/engine"
import type { ValuationTier } from "@shared/scores"

const WEB_RESEARCH_TIERS = new Set<ValuationTier>([
  "established_hit",
  "legacy_franchise",
])
const WEB_RESEARCH_MIN_VISITS = 2_000_000
const WEB_RESEARCH_MIN_PLAYING = 400
const WEB_RESEARCH_MIN_FAVORITES = 100_000

type GameRow = typeof games.$inferSelect

interface OutlierRule {
  flag: string
  matches: (game: GameRow, score: ScoreResult) => boolean
}

const OUTLIER_RULES: readonly OutlierRule[] = [
  {
    flag: "high_visits_low_ccu",
    matches: (game) => game.visits >= 5_000_000 && game.playing < 250,
  },
  {
    flag: "high_ccu_low_revenue_estimate",
    matches: (game, score) =>
      game.playing >= 1500 && score.estimatedMonthlyUsd < game.playing * 80,
  },
  {
    flag: "high_undervalued_inactive_dev",
    matches: (_game, score) =>
      score.undervaluedScore >= 7 && score.activityScore < 4,
  },
  {
    flag: "strong_engagement_modest_ccu",
    matches: (game, score) =>
      score.engagementScore >= 8 &&
      game.playing < 800 &&
      game.visits >= 1_000_000,
  },
  {
    flag: "large_favorite_base_low_ccu",
    matches: (game) => game.favoritedCount >= 500_000 && game.playing < 400,
  },
  {
    flag: "stale_updates_still_popular",
    matches: (game, score) =>
      score.daysSinceUpdate !== null &&
      score.daysSinceUpdate > 120 &&
      game.playing >= 800,
  },
]

export interface AnalysisWebResearch {
  outlierFlags: string[]
  queriesRun: string[]
  findings: WebSearchFinding[]
  scrapedPage: ScrapedPage | null
}

function isPopularEnoughForWeb(game: GameRow, score: ScoreResult): boolean {
  return (
    WEB_RESEARCH_TIERS.has(score.valuationTier) ||
    game.visits >= WEB_RESEARCH_MIN_VISITS ||
    game.playing >= WEB_RESEARCH_MIN_PLAYING ||
    game.favoritedCount >= WEB_RESEARCH_MIN_FAVORITES
  )
}

function analysisQueriesFor(
  title: string,
  outlierFlags: readonly string[]
): string[] {
  const cleanTitle = sanitizeGameTitleForSearch(title)
  if (cleanTitle.length === 0) return []
  const queries = [
    `"${cleanTitle}" Roblox game what is it`,
    `${cleanTitle} Roblox TikTok YouTube community`,
  ]
  if (outlierFlags.length > 0) {
    queries.push(`${cleanTitle} Roblox player count trend dying or growing`)
  }
  return queries
}

export async function fetchAnalysisWebResearch(
  game: GameRow,
  score: ScoreResult,
  signal: AbortSignal
): Promise<AnalysisWebResearch | null> {
  if (!webSearchEnabled()) return null
  if (!isPopularEnoughForWeb(game, score)) return null

  const outlierFlags = OUTLIER_RULES.filter((rule) =>
    rule.matches(game, score)
  ).map((rule) => rule.flag)
  const queriesRun = analysisQueriesFor(game.name, outlierFlags)
  const findings = await runSearchBatch(queriesRun, signal)
  const scrapedPage = pageScrapeEnabled()
    ? await scrapeBestFinding(findings, signal)
    : null
  return { outlierFlags, queriesRun, findings, scrapedPage }
}

async function scrapeBestFinding(
  findings: readonly WebSearchFinding[],
  signal: AbortSignal
): Promise<ScrapedPage | null> {
  const urls = findings.flatMap((finding) =>
    finding.results.map((result) => result.url)
  )
  const target = bestUrlToScrape(urls)
  return target === null ? null : scrapePage(target, signal)
}

export async function fetchRevenueWebResearch(
  title: string,
  signal: AbortSignal
): Promise<WebSearchFinding[]> {
  if (!webSearchEnabled()) return []
  const cleanTitle = sanitizeGameTitleForSearch(title)
  if (cleanTitle.length === 0) return []
  return runSearchBatch(
    [
      `"${cleanTitle}" Roblox gamepasses developer products monetization`,
      `${cleanTitle} Roblox how much money revenue`,
    ],
    signal
  )
}
