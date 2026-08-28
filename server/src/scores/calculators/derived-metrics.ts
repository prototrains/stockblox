import type { BadgeDailyPoint } from "@server/scores/calculators/badge-signals"
import {
  ccuTrajectoryLongevityPoints,
  type CcuTrajectorySignals,
  type CcuTrendDirection,
} from "@server/scores/calculators/ccu-trajectory"
import { DAYS_PER_MONTH } from "@server/scores/calculators/game-age"
import { genreProfileFor } from "@server/scores/calculators/genre-profile"
import { computeGrowthScore } from "@server/scores/calculators/growth"
import type { RetentionEstimate } from "@server/scores/calculators/retention"
import { computeUndervaluedScore } from "@server/scores/calculators/undervalued"
import type { ValuationTier } from "@shared/scores"

const REVENUE_CAP_USD = 8_000_000
const DEFAULT_DAU_PER_CCU = 15
const MAX_GENRE_ARPDAU = 0.12

const MAX_RISK_SCORE = 9
const RISK_TO_SAFETY_POINTS = 2

const ENGAGEMENT_ACQUISITION_WEIGHT = 0.22
const GROWTH_ACQUISITION_WEIGHT = 0.26
const UNDERVALUED_ACQUISITION_WEIGHT = 0.22
const SAFETY_ACQUISITION_WEIGHT = 0.18
const ACTIVITY_ACQUISITION_WEIGHT = 0.12

const AGE_MONTH_LONGEVITY_TIERS = [12, 24, 48]
const VISITS_LONGEVITY_TIERS = [
  25_000_000, 100_000_000, 500_000_000, 1_000_000_000,
]
const FAVORITES_LONGEVITY_TIERS = [500_000, 2_000_000]
const CCU_LONGEVITY_TIERS = [500, 2000, 8000]
const FRESH_UPDATE_LONGEVITY_TIERS = [120, 60]
const LONGEVITY_LIKE_RATIO = 0.55

interface ScoringGameInput {
  playing: number
  visits: number
  favoritedCount: number
  upVotes: number
  downVotes: number
  genre: string
  gamePassCount: number | null
  developerProductCount: number | null
}

interface ScoringSignals {
  ageMonths: number
  daysSinceUpdate: number | null
  trajectory: CcuTrajectorySignals
  visitsPerDay7d: number | null
  visitsPerDay30d: number | null
  favoritesPerDay30d: number | null
  newPlayersSeries: readonly BadgeDailyPoint[]
  farmSuspected: boolean
  estimatedSessionMinutes: number
  retention: RetentionEstimate | null
}

export interface DerivedMetrics {
  likeRatio: number
  engagementScore: number
  activityScore: number
  monetizationScore: number
  growthScore: number
  riskScore: number
  undervaluedScore: number
  acquisitionScore: number
  estimatedMonthlyUsd: number
  valuationTier: ValuationTier
  valuationMonthsLow: number
  valuationMonthsHigh: number
  priceRangeLow: number
  priceRangeHigh: number
  daysSinceUpdate: number | null
  ccuDaysObserved: number
  ccuTrendDirection: CcuTrendDirection
  ccuTrendChangePct: number | null
}

interface Valuation {
  tier: ValuationTier
  monthsLow: number
  monthsHigh: number
}

function tierPoints(value: number, thresholds: readonly number[]): number {
  let points = 0
  for (const threshold of thresholds) {
    if (value >= threshold) points += 1
  }
  return points
}

function freshnessPoints(daysSinceUpdate: number | null): number {
  if (daysSinceUpdate === null) return 0
  let points = 0
  for (const threshold of FRESH_UPDATE_LONGEVITY_TIERS) {
    if (daysSinceUpdate <= threshold) points += 1
  }
  return points
}

function activityArpdauMultiplier(daysSinceUpdate: number | null): number {
  if (daysSinceUpdate === null) return 1
  if (daysSinceUpdate > 365) return 0.55
  if (daysSinceUpdate > 180) return 0.7
  if (daysSinceUpdate > 90) return 0.85
  return 1
}

function staleRevenueFactor(daysSinceUpdate: number | null): number {
  if (daysSinceUpdate === null) return 1
  if (daysSinceUpdate > 365) return 0.65
  if (daysSinceUpdate > 180) return 0.8
  return 1
}

function daysForActivity(daysSinceUpdate: number | null, ccu: number): number {
  if (daysSinceUpdate !== null) return daysSinceUpdate
  if (ccu >= 500) return 45
  if (ccu >= 50) return 120
  return 200
}

function favoriteEngagementSignal(
  visits: number,
  favorites: number,
  likeRatio: number
): number {
  const visitFavoriteRatio = visits / Math.max(favorites, 1)
  const favoriteDensity = Math.min(1, favorites / Math.max(visits / 500, 1))
  const likeSignal = Math.min(1, Math.max(0, (likeRatio - 0.5) * 2))
  const visitPenalty = Math.min(1, 800 / Math.max(visitFavoriteRatio, 1))
  return Math.min(
    1,
    Math.max(
      0.35,
      favoriteDensity * 0.4 + likeSignal * 0.35 + visitPenalty * 0.25
    )
  )
}

function estimateMonthlyRevenueUsd(
  input: ScoringGameInput,
  ageMonths: number,
  daysSinceUpdate: number | null,
  engagement: number,
  activityMultiplier: number
): number {
  const ccu = input.playing
  if (ccu <= 0 && input.visits <= 0) return 0

  const arpdau =
    genreProfileFor(input.genre).arpdau *
    activityMultiplier *
    (0.55 + engagement * 0.45)

  const conversionRate = Math.min(0.045, Math.max(0.008, 0.018 * engagement))
  const spendPerPayerPerDay = Math.min(2.5, Math.max(0.6, arpdau * 18))

  const revenueFromCcu =
    ccu * conversionRate * spendPerPayerPerDay * DAYS_PER_MONTH
  const revenueFromDau = ccu * DEFAULT_DAU_PER_CCU * arpdau * DAYS_PER_MONTH
  const visitFloor = (input.visits / ageMonths) * 0.00012 * engagement

  const bounded = Math.min(
    Math.max(revenueFromCcu, revenueFromDau * 0.65, visitFloor),
    ccu > 0 ? ccu * 90 : REVENUE_CAP_USD,
    REVENUE_CAP_USD
  )
  return Math.round(bounded * staleRevenueFactor(daysSinceUpdate))
}

function longevityPoints(
  input: ScoringGameInput,
  likeRatio: number,
  ageMonths: number,
  daysSinceUpdate: number | null,
  trajectory: CcuTrajectorySignals
): number {
  return (
    tierPoints(ageMonths, AGE_MONTH_LONGEVITY_TIERS) +
    tierPoints(input.visits, VISITS_LONGEVITY_TIERS) +
    tierPoints(input.favoritedCount, FAVORITES_LONGEVITY_TIERS) +
    tierPoints(input.playing, CCU_LONGEVITY_TIERS) +
    (likeRatio >= LONGEVITY_LIKE_RATIO ? 1 : 0) +
    freshnessPoints(daysSinceUpdate) +
    ccuTrajectoryLongevityPoints(trajectory)
  )
}

function resolveValuation(
  input: ScoringGameInput,
  likeRatio: number,
  ageMonths: number,
  daysSinceUpdate: number | null,
  trajectory: CcuTrajectorySignals
): Valuation {
  const ccu = input.playing
  const longevity = longevityPoints(
    input,
    likeRatio,
    ageMonths,
    daysSinceUpdate,
    trajectory
  )

  const megaFranchise =
    ageMonths >= 48 &&
    input.visits >= 1_000_000_000 &&
    ccu >= 2000 &&
    likeRatio >= 0.55

  const legacyFranchise =
    megaFranchise ||
    (input.visits >= 500_000_000 &&
      ageMonths >= 36 &&
      ccu >= 1500 &&
      likeRatio >= 0.52) ||
    (input.visits >= 100_000_000 &&
      input.favoritedCount >= 2_000_000 &&
      ageMonths >= 24 &&
      ccu >= 800)

  if (legacyFranchise) {
    if (megaFranchise && input.visits >= 5_000_000_000 && ccu >= 5000) {
      return { tier: "legacy_franchise", monthsLow: 14, monthsHigh: 24 }
    }
    return { tier: "legacy_franchise", monthsLow: 8, monthsHigh: 15 }
  }

  if (
    longevity >= 8 &&
    input.visits >= 25_000_000 &&
    ccu >= 400 &&
    ageMonths >= 12
  ) {
    return { tier: "established_hit", monthsLow: 5, monthsHigh: 8 }
  }

  if (longevity >= 5 && input.visits >= 5_000_000 && ccu >= 150) {
    return { tier: "established_hit", monthsLow: 3, monthsHigh: 5 }
  }

  return { tier: "typical", monthsLow: 2, monthsHigh: 3 }
}

export function calculateDerivedMetrics(
  input: ScoringGameInput,
  now: number,
  signals: ScoringSignals
): DerivedMetrics {
  const trajectory = signals.trajectory
  const daysSinceUpdate = signals.daysSinceUpdate
  const ccu = input.playing
  const favorites = input.favoritedCount
  const totalVotes = input.upVotes + input.downVotes
  const likeRatio = totalVotes > 0 ? input.upVotes / totalVotes : 0.5

  const activityDays = daysForActivity(daysSinceUpdate, ccu)
  const activityScore = Math.max(0, 10 - Math.min(10, activityDays / 36.5))

  const visitFavoriteRatio = input.visits / Math.max(favorites, 1)
  const engagementScore = Math.min(
    10,
    likeRatio * 4 + Math.min(6, 600 / Math.max(visitFavoriteRatio, 1))
  )

  const engagement = favoriteEngagementSignal(
    input.visits,
    favorites,
    likeRatio
  )
  const activityMultiplier = activityArpdauMultiplier(daysSinceUpdate)
  const estimatedMonthlyUsd = estimateMonthlyRevenueUsd(
    input,
    signals.ageMonths,
    daysSinceUpdate,
    engagement,
    activityMultiplier
  )

  const monetizationScore = Math.min(
    10,
    10 *
      (genreProfileFor(input.genre).arpdau / MAX_GENRE_ARPDAU) *
      (0.45 + engagement * 0.55) *
      activityMultiplier
  )

  const growthScore = computeGrowthScore(
    {
      favoritedCount: favorites,
      trajectory,
      visitsPerDay7d: signals.visitsPerDay7d,
      visitsPerDay30d: signals.visitsPerDay30d,
      favoritesPerDay30d: signals.favoritesPerDay30d,
      newPlayersSeries: signals.newPlayersSeries,
      farmSuspected: signals.farmSuspected,
    },
    now
  )

  let riskScore = 4
  if (activityDays > 500) riskScore += 2
  else if (activityDays > 200) riskScore += 1
  if (favorites < 5000) riskScore += 1.5
  if (likeRatio < 0.6) riskScore += 1.5
  riskScore = Math.min(10, riskScore)

  const undervaluedScore = computeUndervaluedScore({
    playing: ccu,
    visits: input.visits,
    favoritedCount: favorites,
    likeRatio,
    totalVotes,
    genre: input.genre,
    gamePassCount: input.gamePassCount,
    developerProductCount: input.developerProductCount,
    estimatedSessionMinutes: signals.estimatedSessionMinutes,
    retention: signals.retention,
    visitsPerDay30d: signals.visitsPerDay30d,
    favoritesPerDay30d: signals.favoritesPerDay30d,
    trajectory,
    daysSinceUpdate,
  })

  const safetyScore = Math.max(
    0,
    Math.min(10, (MAX_RISK_SCORE - riskScore) * RISK_TO_SAFETY_POINTS)
  )
  const acquisitionScore =
    Math.round(
      (engagementScore * ENGAGEMENT_ACQUISITION_WEIGHT +
        activityScore * ACTIVITY_ACQUISITION_WEIGHT +
        growthScore * GROWTH_ACQUISITION_WEIGHT +
        safetyScore * SAFETY_ACQUISITION_WEIGHT +
        undervaluedScore * UNDERVALUED_ACQUISITION_WEIGHT) *
        10
    ) / 10

  const valuation = resolveValuation(
    input,
    likeRatio,
    signals.ageMonths,
    daysSinceUpdate,
    trajectory
  )

  return {
    likeRatio,
    engagementScore,
    activityScore,
    monetizationScore,
    growthScore,
    riskScore,
    undervaluedScore,
    acquisitionScore,
    estimatedMonthlyUsd,
    valuationTier: valuation.tier,
    valuationMonthsLow: valuation.monthsLow,
    valuationMonthsHigh: valuation.monthsHigh,
    priceRangeLow: Math.round(estimatedMonthlyUsd * valuation.monthsLow),
    priceRangeHigh: Math.round(estimatedMonthlyUsd * valuation.monthsHigh),
    daysSinceUpdate,
    ccuDaysObserved: trajectory.daysObserved,
    ccuTrendDirection: trajectory.trendDirection,
    ccuTrendChangePct: trajectory.trendChangePct,
  }
}
