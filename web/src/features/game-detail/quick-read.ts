import type { InvestmentRating } from "@shared/insights"
import type { GameDetail, GameScore } from "@web/features/game-detail/queries"
import {
  formatCompact,
  formatCount,
  formatPercent,
  formatUsd,
} from "@web/lib/format"

const MAX_POINTS = 4

const MIN_VOTES = 100
const LIKED_RATIO = 0.85
const DISLIKED_RATIO = 0.6

const FRESH_UPDATE_DAYS = 30
const STALE_UPDATE_DAYS = 180
const DAYS_PER_MONTH = 30

const STEADY_CCU = 100
const TINY_CCU = 20
const FEW_ITEMS_FOR_SALE = 5
const MIN_CCU_TO_MONETIZE = 50

const FADED_PEAK_CCU = 500
const FADED_PEAK_RATIO = 0.1

const VISITS_GROWTH_PCT = 10
const RETENTION_EDGE_PCT = 2
const SHORT_HISTORY_DAYS = 7

const VERDICTS = {
  strong_buy: "Scores high. Look into this one.",
  buy: "Worth a closer look.",
  hold: "Mixed numbers. Wait for a better price or trend.",
  avoid: "Hard to justify on these numbers.",
} satisfies Record<InvestmentRating, string>

interface QuickRead {
  verdict: string
  valuation: string
  strengths: string[]
  concerns: string[]
  questions: string[]
}

interface QuickReadFacts {
  game: GameDetail
  score: GameScore
  votes: number
  usualCcu: number
  trendPct: number | null
  itemsForSale: number | null
  updateAge: string | null
}

function presentPoints(points: readonly (string | false | null)[]): string[] {
  return points
    .filter((point) => typeof point === "string")
    .slice(0, MAX_POINTS)
}

function describeDays(days: number): string {
  if (days < DAYS_PER_MONTH * 2) return formatCount(Math.round(days), "day")
  return formatCount(Math.round(days / DAYS_PER_MONTH), "month")
}

function factsFrom(game: GameDetail, score: GameScore): QuickReadFacts {
  const { gamePassCount, developerProductCount } = game
  return {
    game,
    score,
    votes: game.upVotes + game.downVotes,
    usualCcu:
      score.medianDailyPeakCcu > 0 ? score.medianDailyPeakCcu : game.playing,
    trendPct: score.ccuTrendChangePct,
    itemsForSale:
      gamePassCount === null || developerProductCount === null
        ? null
        : gamePassCount + developerProductCount,
    updateAge:
      score.daysSinceUpdate === null
        ? null
        : describeDays(score.daysSinceUpdate),
  }
}

function updatedWithin(score: GameScore, days: number): boolean {
  return score.daysSinceUpdate !== null && score.daysSinceUpdate <= days
}

function untouchedFor(score: GameScore, days: number): boolean {
  return score.daysSinceUpdate !== null && score.daysSinceUpdate > days
}

function hasUntappedStore({ itemsForSale, usualCcu }: QuickReadFacts): boolean {
  return (
    itemsForSale !== null &&
    itemsForSale <= FEW_ITEMS_FOR_SALE &&
    usualCcu >= MIN_CCU_TO_MONETIZE
  )
}

function retentionEdge(score: GameScore): number | null {
  const retention = score.inferredAnalytics.retention
  if (retention === null || retention.confidence === "low") return null
  return retention.d1Pct - retention.benchmarkD1Pct
}

function retentionComparison(score: GameScore): string {
  const retention = score.inferredAnalytics.retention
  return `${retention?.d1Pct}% vs ${retention?.benchmarkD1Pct}% for the genre`
}

function strengthsOf(facts: QuickReadFacts): string[] {
  const { game, score, votes, usualCcu, trendPct, itemsForSale, updateAge } =
    facts
  const direction = score.ccuTrendDirection
  const edge = retentionEdge(score)
  return presentPoints([
    (direction === "surging" || direction === "rising") &&
      trendPct !== null &&
      trendPct > 0 &&
      `CCU is up ${Math.abs(trendPct)}% on the prior 4 weeks.`,
    votes >= MIN_VOTES &&
      score.likeRatio >= LIKED_RATIO &&
      `Players like it: ${formatPercent(score.likeRatio, 0)} of ${formatCompact(votes)} votes are likes.`,
    edge !== null &&
      edge >= RETENTION_EDGE_PCT &&
      `Players come back more than usual: day 1 retention around ${retentionComparison(score)}.`,
    untouchedFor(score, STALE_UPDATE_DAYS) &&
      usualCcu >= STEADY_CCU &&
      `Still reaches ${formatCompact(usualCcu)} CCU a day with no update in ${updateAge}.`,
    hasUntappedStore(facts) &&
      `Only ${formatCount(itemsForSale ?? 0, "item")} for sale, so there is room to earn more.`,
    score.visitsGrowthPct !== null &&
      score.visitsGrowthPct >= VISITS_GROWTH_PCT &&
      `Visits this week are ${score.visitsGrowthPct}% above the 30-day average.`,
    updatedWithin(score, FRESH_UPDATE_DAYS) &&
      `Last updated ${(score.daysSinceUpdate ?? 0) < 1 ? "today" : `${updateAge} ago`}, so it is being looked after.`,
    game.creatorVerified && "The creator is verified.",
  ])
}

function concernsOf(facts: QuickReadFacts): string[] {
  const { game, score, votes, usualCcu, trendPct, updateAge } = facts
  const direction = score.ccuTrendDirection
  const edge = retentionEdge(score)
  return presentPoints([
    (direction === "declining" || direction === "collapsing") &&
      trendPct !== null &&
      trendPct < 0 &&
      `CCU is down ${Math.abs(trendPct)}% on the prior 4 weeks.`,
    game.peakCcu >= FADED_PEAK_CCU &&
      usualCcu < game.peakCcu * FADED_PEAK_RATIO &&
      `Once hit ${formatCompact(game.peakCcu)} CCU and now peaks around ${formatCompact(usualCcu)} a day.`,
    score.inferredAnalytics.farmSuspected &&
      "The badges look like a badge farm, so some visits may not be real players.",
    score.ccuDaysObserved < SHORT_HISTORY_DAYS &&
      `Only ${formatCount(score.ccuDaysObserved, "day")} of CCU history so far, so treat the estimates as rough.`,
    votes >= MIN_VOTES &&
      score.likeRatio < DISLIKED_RATIO &&
      `Only ${formatPercent(score.likeRatio, 0)} of ${formatCompact(votes)} votes are likes.`,
    untouchedFor(score, STALE_UPDATE_DAYS) && `No update in ${updateAge}.`,
    usualCcu < TINY_CCU &&
      `Small audience: about ${formatCount(usualCcu, "player")} at its daily peak.`,
    edge !== null &&
      edge <= -RETENTION_EDGE_PCT &&
      `Players leave sooner than usual: day 1 retention around ${retentionComparison(score)}.`,
  ])
}

function questionsFor(facts: QuickReadFacts): string[] {
  const { game, score, updateAge } = facts
  const direction = score.ccuTrendDirection
  return presentPoints([
    "Can you share the Creator Dashboard revenue page for the last 90 days?",
    game.creatorType === "Group"
      ? "Is the whole group for sale, or just the game?"
      : "Who else has worked on it, and do they own any of the code or art?",
    (direction === "declining" || direction === "collapsing") &&
      "What changed when players started leaving?",
    (direction === "surging" || direction === "rising") &&
      "Were ads running during the recent growth?",
    untouchedFor(score, STALE_UPDATE_DAYS) &&
      `Why have there been no updates in ${updateAge}?`,
    hasUntappedStore(facts) &&
      "Which passes or products have you tried, and what sold?",
    "What do you spend each month on ads and staff?",
  ])
}

function valuationOf(score: GameScore): string {
  if (score.estimatedMonthlyUsd <= 0) {
    return "There is not enough activity to estimate revenue."
  }
  return `Estimated ${formatUsd(score.estimatedMonthlyUsd)} a month, which puts the price around ${formatUsd(score.priceRangeLow)} - ${formatUsd(score.priceRangeHigh)}.`
}

export function quickReadOf(game: GameDetail, score: GameScore): QuickRead {
  const facts = factsFrom(game, score)
  return {
    verdict: VERDICTS[score.investmentRating],
    valuation: valuationOf(score),
    strengths: strengthsOf(facts),
    concerns: concernsOf(facts),
    questions: questionsFor(facts),
  }
}
