import { weightedMedian, type WeightedValue } from "@server/core/statistics"
import {
  forEachDaySlice,
  type CcuSegment,
} from "@server/scores/calculators/ccu-segments"
import { genreProfileFor } from "@server/scores/calculators/genre-profile"
import type { EstimateConfidence } from "@shared/scores"
import { DAY_MS, MINUTES_PER_DAY } from "@shared/time"

const AVERAGE_CCU_WINDOW_MS = 7 * DAY_MS

const VISITS_WEIGHT = 1
const BADGE_WEIGHT = 0.8
const CCU_WEIGHT = 0.7
const AGREEMENT_RATIO_FOR_HIGH = 1.75
const MULTI_CANDIDATE_LOW_FACTOR = 0.8
const MULTI_CANDIDATE_HIGH_FACTOR = 1.25
const SINGLE_CANDIDATE_LOW_FACTOR = 0.5
const SINGLE_CANDIDATE_HIGH_FACTOR = 2
const MIN_BADGE_SAMPLE_DAYS = 3

export interface DauEstimate {
  estimate: number
  low: number
  high: number
  confidence: EstimateConfidence
}

interface DauEstimateInput {
  genre: string
  visitsPerDay7d: number | null
  visitsPerDay30d: number | null
  estimatedSessionMinutes: number
  badgeImpliedDau: number | null
  badgeSampleDays: number
}

function averageCcu(
  segments: readonly CcuSegment[],
  windowStart: number,
  now: number
): number | null {
  let weightedCcuMs = 0
  let coverageMs = 0
  forEachDaySlice(segments, windowStart, now, (_dayStart, ccu, sliceMs) => {
    weightedCcuMs += ccu * sliceMs
    coverageMs += sliceMs
  })
  if (coverageMs <= 0) return null
  return weightedCcuMs / coverageMs
}

function agreementConfidence(
  lowest: number,
  highest: number
): EstimateConfidence {
  return lowest > 0 && highest / lowest <= AGREEMENT_RATIO_FOR_HIGH
    ? "high"
    : "medium"
}

export function estimateDau(
  segments: readonly CcuSegment[],
  input: DauEstimateInput,
  now: number
): DauEstimate | null {
  const sessionsPerUser = genreProfileFor(input.genre).sessionsPerUserPerDay
  const candidates: WeightedValue[] = []

  const sessionsPerDay = input.visitsPerDay7d ?? input.visitsPerDay30d
  if (sessionsPerDay !== null && sessionsPerDay > 0) {
    candidates.push({
      weight: VISITS_WEIGHT,
      value: sessionsPerDay / sessionsPerUser,
    })
  }

  const ccu = averageCcu(segments, now - AVERAGE_CCU_WINDOW_MS, now)
  if (ccu !== null && ccu > 0) {
    const minutesPerUserPerDay =
      Math.max(input.estimatedSessionMinutes, 1) * sessionsPerUser
    candidates.push({
      weight: CCU_WEIGHT,
      value: (ccu * MINUTES_PER_DAY) / minutesPerUserPerDay,
    })
  }

  if (
    input.badgeImpliedDau !== null &&
    input.badgeImpliedDau > 0 &&
    input.badgeSampleDays >= MIN_BADGE_SAMPLE_DAYS
  ) {
    candidates.push({ weight: BADGE_WEIGHT, value: input.badgeImpliedDau })
  }

  const estimate = weightedMedian(candidates)
  if (estimate === null || estimate <= 0) return null

  const values = candidates.map((candidate) => candidate.value)
  const lowest = Math.min(...values)
  const highest = Math.max(...values)
  const corroborated = candidates.length >= 2

  const low = corroborated
    ? lowest * MULTI_CANDIDATE_LOW_FACTOR
    : estimate * SINGLE_CANDIDATE_LOW_FACTOR
  const high = corroborated
    ? highest * MULTI_CANDIDATE_HIGH_FACTOR
    : estimate * SINGLE_CANDIDATE_HIGH_FACTOR

  let confidence: EstimateConfidence = "low"
  if (corroborated) {
    confidence = agreementConfidence(lowest, highest)
  } else if (sessionsPerDay !== null && sessionsPerDay > 0) {
    confidence = "medium"
  }

  return {
    estimate: Math.round(estimate),
    low: Math.max(0, Math.round(low)),
    high: Math.round(high),
    confidence,
  }
}
