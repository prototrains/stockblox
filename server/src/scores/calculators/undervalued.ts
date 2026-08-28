import { bookmarkPoints } from "@server/scores/calculators/bookmark"
import type {
  CcuTrajectorySignals,
  CcuTrendDirection,
} from "@server/scores/calculators/ccu-trajectory"
import { genreProfileFor } from "@server/scores/calculators/genre-profile"
import type { RetentionEstimate } from "@server/scores/calculators/retention"
import {
  blendSignals,
  clampPoints,
  MAX_POINTS,
  ratioPoints,
  type WeightedSignal,
} from "@server/scores/calculators/signal-blend"
import type { EstimateConfidence } from "@shared/scores"

const PRIOR_WEIGHT = 0.6
const SENTIMENT_WEIGHT = 1
const BOOKMARK_WEIGHT = 1
const SESSION_WEIGHT = 0.8
const RETENTION_WEIGHT = 1

const MIN_VOTES = 50
const FULL_CONFIDENCE_VOTES = 1000
const NEUTRAL_LIKE_RATIO = 0.5
const LIKE_RATIO_SPAN = 0.4

const SESSION_SPAN = 1.8
const RETENTION_SPAN = 2

const RETENTION_CONFIDENCE_WEIGHT: Record<EstimateConfidence, number> = {
  high: 1,
  medium: 0.7,
  low: 0.4,
}

const REACH_FLOOR_CCU = 20
const REACH_CEILING_CCU = 20_000
const AUDIENCE_FULL_CCU = 50

const QUALITY_WEIGHT = 0.55
const OPPORTUNITY_WEIGHT = 0.45
const REACH_HEADROOM_SHARE = 0.75
const MONETIZATION_HEADROOM_SHARE = 0.25
const NEUTRAL_MONETIZATION_SURFACES = 8
const MONETIZATION_SPAN = 6

const DECLINING_MIN_DAYS = 14
const DRAWDOWN_MIN_DAYS = 30
const DRAWDOWN_RATIO = 0.15
const DRAWDOWN_FACTOR = 0.7
const ABANDONED_DAYS = 540
const ABANDONED_FACTOR = 0.85

const TREND_VIABILITY_FACTOR: Record<CcuTrendDirection, number> = {
  surging: 1,
  rising: 1,
  flat: 1,
  declining: 0.75,
  collapsing: 0.55,
  unknown: 1,
}

interface UndervaluedInput {
  playing: number
  visits: number
  favoritedCount: number
  likeRatio: number
  totalVotes: number
  genre: string
  gamePassCount: number | null
  developerProductCount: number | null
  estimatedSessionMinutes: number
  retention: RetentionEstimate | null
  visitsPerDay30d: number | null
  favoritesPerDay30d: number | null
  trajectory: CcuTrajectorySignals
  daysSinceUpdate: number | null
}

function sentimentSignal(input: UndervaluedInput): WeightedSignal | null {
  if (input.totalVotes < MIN_VOTES) return null
  return {
    weight:
      SENTIMENT_WEIGHT * Math.min(1, input.totalVotes / FULL_CONFIDENCE_VOTES),
    points: clampPoints(
      ((input.likeRatio - NEUTRAL_LIKE_RATIO) / LIKE_RATIO_SPAN) * MAX_POINTS
    ),
  }
}

function favoritesPerVisit(input: UndervaluedInput): number | null {
  const favoritesPerDay = input.favoritesPerDay30d
  const visitsPerDay = input.visitsPerDay30d
  if (favoritesPerDay !== null && visitsPerDay !== null && visitsPerDay > 0) {
    return favoritesPerDay / visitsPerDay
  }
  if (input.visits <= 0) return null
  return input.favoritedCount / input.visits
}

function bookmarkSignal(input: UndervaluedInput): WeightedSignal | null {
  const rate = favoritesPerVisit(input)
  if (rate === null) return null
  return { weight: BOOKMARK_WEIGHT, points: bookmarkPoints(rate) }
}

function sessionSignal(input: UndervaluedInput): WeightedSignal | null {
  if (input.estimatedSessionMinutes <= 0) return null
  const baseline = genreProfileFor(input.genre).sessionMinutes
  return {
    weight: SESSION_WEIGHT,
    points: ratioPoints(input.estimatedSessionMinutes / baseline, SESSION_SPAN),
  }
}

function retentionSignal(input: UndervaluedInput): WeightedSignal | null {
  const retention = input.retention
  if (retention === null || retention.benchmarkD7Pct <= 0) return null
  return {
    weight:
      RETENTION_WEIGHT * RETENTION_CONFIDENCE_WEIGHT[retention.confidence],
    points: ratioPoints(
      retention.d7Pct / retention.benchmarkD7Pct,
      RETENTION_SPAN
    ),
  }
}

function reachHeadroom(liveCcu: number): number {
  if (liveCcu <= REACH_FLOOR_CCU) return 1
  const spanned =
    Math.log(liveCcu / REACH_FLOOR_CCU) /
    Math.log(REACH_CEILING_CCU / REACH_FLOOR_CCU)
  return Math.max(0, 1 - Math.min(1, spanned))
}

function monetizationHeadroom(input: UndervaluedInput): number | null {
  if (input.gamePassCount === null && input.developerProductCount === null) {
    return null
  }
  const surfaces =
    (input.gamePassCount ?? 0) + (input.developerProductCount ?? 0)
  const points = ratioPoints(
    NEUTRAL_MONETIZATION_SURFACES / Math.max(surfaces, 1),
    MONETIZATION_SPAN
  )
  return points / MAX_POINTS
}

function untappedShare(input: UndervaluedInput, liveCcu: number): number {
  const audienceHeadroom = reachHeadroom(liveCcu)
  const monetization = monetizationHeadroom(input)
  if (monetization === null) return audienceHeadroom
  return (
    audienceHeadroom * REACH_HEADROOM_SHARE +
    monetization * MONETIZATION_HEADROOM_SHARE
  )
}

function viabilityFactor(input: UndervaluedInput, liveCcu: number): number {
  const trajectory = input.trajectory
  let factor = Math.min(1, Math.sqrt(liveCcu / AUDIENCE_FULL_CCU))
  if (trajectory.daysObserved >= DECLINING_MIN_DAYS) {
    factor *= TREND_VIABILITY_FACTOR[trajectory.trendDirection]
  }
  if (
    trajectory.daysObserved >= DRAWDOWN_MIN_DAYS &&
    trajectory.peakInWindow > 0 &&
    liveCcu / trajectory.peakInWindow < DRAWDOWN_RATIO
  ) {
    factor *= DRAWDOWN_FACTOR
  }
  if (
    input.daysSinceUpdate !== null &&
    input.daysSinceUpdate > ABANDONED_DAYS
  ) {
    factor *= ABANDONED_FACTOR
  }
  return factor
}

export function computeUndervaluedScore(input: UndervaluedInput): number {
  const quality = blendSignals(
    [
      sentimentSignal(input),
      bookmarkSignal(input),
      sessionSignal(input),
      retentionSignal(input),
    ],
    PRIOR_WEIGHT
  )
  const liveCcu = Math.max(input.playing, input.trajectory.medianDailyPeak)
  const opportunity = quality * untappedShare(input, liveCcu)
  return clampPoints(
    (quality * QUALITY_WEIGHT + opportunity * OPPORTUNITY_WEIGHT) *
      viabilityFactor(input, liveCcu)
  )
}
