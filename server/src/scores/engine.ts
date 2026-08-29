import { and, eq, gte } from "drizzle-orm"

import { db } from "@server/db"
import { badgeStatSamples, badges } from "@server/db/schema/badges"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { gameDailySnapshots } from "@server/db/schema/game-history"
import type { games } from "@server/db/schema/games"
import { groupMemberSamples } from "@server/db/schema/group-member-samples"
import {
  deriveBadgeSignals,
  type BadgeDerivedSignals,
} from "@server/scores/calculators/badge-signals"
import type { CcuSegment } from "@server/scores/calculators/ccu-segments"
import {
  CCU_TRAJECTORY_WINDOW_MS,
  computeCcuTrajectory,
} from "@server/scores/calculators/ccu-trajectory"
import { deriveDailySnapshotSignals } from "@server/scores/calculators/daily-snapshots"
import { estimateDau, type DauEstimate } from "@server/scores/calculators/dau"
import {
  calculateDerivedMetrics,
  type DerivedMetrics,
} from "@server/scores/calculators/derived-metrics"
import {
  ageDaysOf,
  ageMonthsOf,
  DAYS_PER_MONTH,
  daysSinceUpdateOf,
} from "@server/scores/calculators/game-age"
import {
  estimateRetention,
  type RetentionEstimate,
} from "@server/scores/calculators/retention"
import { estimateSessionMinutes } from "@server/scores/calculators/session-length"
import type { InvestmentRating } from "@shared/insights"
import { DAY_MS, HOUR_MS } from "@shared/time"

const BADGE_SIGNAL_WINDOW_MS = 90 * DAY_MS
const GROUP_GROWTH_WINDOW_MS = 30 * DAY_MS
const GROUP_GROWTH_MIN_SPAN_DAYS = 7

const STRONG_BUY_SCORE = 7.5
const HOLD_SCORE = 4

export const BUY_SCORE = 6

type GameRow = typeof games.$inferSelect

interface HourlyCcuSample {
  hourTs: number
  peakCcu: number
}

interface DailySnapshot {
  dayTs: number
  playing: number
  visits: number
  favoritedCount: number
}

interface InferredAnalytics {
  dau: DauEstimate | null
  newPlayersPerDay: number | null
  retention: RetentionEstimate | null
  badgeCount: number
  badgeSampleDays: number
  farmSuspected: boolean
}

export interface ScoreResult extends DerivedMetrics {
  estimatedSessionMinutes: number
  visitsPerDay7d: number | null
  visitsPerDay30d: number | null
  visitsGrowthPct: number | null
  favoritesPerDay30d: number | null
  medianDailyPeakCcu: number
  floorDailyPeakCcu: number
  peakCcuInWindow: number
  investmentRating: InvestmentRating
  inferredAnalytics: InferredAnalytics
  computedAt: number
}

export function investmentRatingFor(
  acquisitionScore: number
): InvestmentRating {
  if (acquisitionScore >= STRONG_BUY_SCORE) return "strong_buy"
  if (acquisitionScore >= BUY_SCORE) return "buy"
  if (acquisitionScore >= HOLD_SCORE) return "hold"
  return "avoid"
}

async function hourlyCcuSamples(
  universeId: number,
  windowStart: number
): Promise<HourlyCcuSample[]> {
  return db
    .select({ hourTs: ccuSamples.hourTs, peakCcu: ccuSamples.peakCcu })
    .from(ccuSamples)
    .where(
      and(
        eq(ccuSamples.universeId, universeId),
        gte(ccuSamples.hourTs, windowStart)
      )
    )
    .orderBy(ccuSamples.hourTs)
}

async function dailySnapshots(
  universeId: number,
  windowStart: number
): Promise<DailySnapshot[]> {
  return db
    .select({
      dayTs: gameDailySnapshots.dayTs,
      playing: gameDailySnapshots.playing,
      visits: gameDailySnapshots.visits,
      favoritedCount: gameDailySnapshots.favoritedCount,
    })
    .from(gameDailySnapshots)
    .where(
      and(
        eq(gameDailySnapshots.universeId, universeId),
        gte(gameDailySnapshots.dayTs, windowStart)
      )
    )
    .orderBy(gameDailySnapshots.dayTs)
}

function ccuSegmentsFrom(
  hourly: readonly HourlyCcuSample[],
  daily: readonly DailySnapshot[],
  now: number
): CcuSegment[] {
  const segments: CcuSegment[] = hourly.map((sample) => ({
    startTs: sample.hourTs,
    endTs: sample.hourTs + HOUR_MS,
    ccu: sample.peakCcu,
  }))
  const earliestHourTs = hourly[0]?.hourTs ?? now
  for (const snapshot of daily) {
    if (snapshot.dayTs >= earliestHourTs) continue
    segments.push({
      startTs: snapshot.dayTs,
      endTs: snapshot.dayTs + DAY_MS,
      ccu: snapshot.playing,
    })
  }
  return segments
}

async function badgeSignalsFor(
  universeId: number,
  now: number
): Promise<BadgeDerivedSignals> {
  const catalog = await db
    .select({
      badgeId: badges.badgeId,
      enabled: badges.enabled,
      name: badges.name,
      description: badges.description,
    })
    .from(badges)
    .where(eq(badges.universeId, universeId))
  if (catalog.length === 0) return deriveBadgeSignals(catalog, [], now)

  const samples = await db
    .select({
      badgeId: badgeStatSamples.badgeId,
      dayTs: badgeStatSamples.dayTs,
      awardedCount: badgeStatSamples.awardedCount,
      pastDayAwardedCount: badgeStatSamples.pastDayAwardedCount,
      winRatePercentage: badgeStatSamples.winRatePercentage,
    })
    .from(badgeStatSamples)
    .where(
      and(
        eq(badgeStatSamples.universeId, universeId),
        gte(badgeStatSamples.dayTs, now - BADGE_SIGNAL_WINDOW_MS)
      )
    )
  return deriveBadgeSignals(catalog, samples, now)
}

async function groupMemberGrowthPerDay(
  game: GameRow,
  now: number
): Promise<number | null> {
  if (game.creatorType !== "Group" || game.creatorId <= 0) return null
  const rows = await db
    .select({
      dayTs: groupMemberSamples.dayTs,
      memberCount: groupMemberSamples.memberCount,
    })
    .from(groupMemberSamples)
    .where(
      and(
        eq(groupMemberSamples.groupId, game.creatorId),
        gte(groupMemberSamples.dayTs, now - GROUP_GROWTH_WINDOW_MS)
      )
    )
    .orderBy(groupMemberSamples.dayTs)
  const earliest = rows[0]
  const latest = rows.at(-1)
  if (earliest === undefined || latest === undefined) return null
  const spanDays = (latest.dayTs - earliest.dayTs) / DAY_MS
  if (spanDays < GROUP_GROWTH_MIN_SPAN_DAYS) return null
  return (latest.memberCount - earliest.memberCount) / spanDays
}

export async function computeScore(
  game: GameRow,
  now: number
): Promise<ScoreResult> {
  const historyStart = now - CCU_TRAJECTORY_WINDOW_MS
  const [hourly, snapshots, badgeSignals, groupGrowthPerDay] =
    await Promise.all([
      hourlyCcuSamples(game.universeId, historyStart),
      dailySnapshots(game.universeId, historyStart),
      badgeSignalsFor(game.universeId, now),
      groupMemberGrowthPerDay(game, now),
    ])

  const segments = ccuSegmentsFrom(hourly, snapshots, now)
  const daily = deriveDailySnapshotSignals(snapshots, now)
  const trajectory = computeCcuTrajectory(segments, game.playing, now)
  const ageMonths = ageMonthsOf(game.createdAt, now)

  const estimatedSessionMinutes = estimateSessionMinutes(
    segments,
    {
      genre: game.genre,
      currentCcu: game.playing,
      lifetimeVisitsPerDay: game.visits / (ageMonths * DAYS_PER_MONTH),
      dailyVisitsDeltas: daily.visitsDeltas,
    },
    now
  )

  const dau = estimateDau(
    segments,
    {
      genre: game.genre,
      visitsPerDay7d: daily.visitsPerDay7d,
      visitsPerDay30d: daily.visitsPerDay30d,
      estimatedSessionMinutes,
      badgeImpliedDau: badgeSignals.impliedDau,
      badgeSampleDays: badgeSignals.sampleDays,
    },
    now
  )

  const retention = estimateRetention({
    genre: game.genre,
    ageDays: ageDaysOf(game.createdAt, now),
    trajectory,
    visitsDeltas: daily.visitsDeltas,
    visitsPerDay30d: daily.visitsPerDay30d,
    favoritesPerDay30d: daily.favoritesPerDay30d,
    newPlayersSeries: badgeSignals.newPlayersSeries,
    newPlayersPerDay: badgeSignals.newPlayersPerDay,
    dau,
    groupMemberGrowthPerDay: groupGrowthPerDay,
  })

  const metrics = calculateDerivedMetrics(game, now, {
    ageMonths,
    daysSinceUpdate: daysSinceUpdateOf(game.updatedAt, game.createdAt, now),
    trajectory,
    visitsPerDay7d: daily.visitsPerDay7d,
    visitsPerDay30d: daily.visitsPerDay30d,
    favoritesPerDay30d: daily.favoritesPerDay30d,
    newPlayersSeries: badgeSignals.newPlayersSeries,
    farmSuspected: badgeSignals.farmSuspected,
    estimatedSessionMinutes,
    retention,
  })

  return {
    ...metrics,
    estimatedSessionMinutes,
    visitsPerDay7d: daily.visitsPerDay7d,
    visitsPerDay30d: daily.visitsPerDay30d,
    visitsGrowthPct: daily.visitsGrowthPct,
    favoritesPerDay30d: daily.favoritesPerDay30d,
    medianDailyPeakCcu: trajectory.medianDailyPeak,
    floorDailyPeakCcu: trajectory.floorDailyPeak,
    peakCcuInWindow: trajectory.peakInWindow,
    investmentRating: investmentRatingFor(metrics.acquisitionScore),
    inferredAnalytics: {
      dau,
      newPlayersPerDay: badgeSignals.newPlayersPerDay,
      retention,
      badgeCount: badgeSignals.badgeCount,
      badgeSampleDays: badgeSignals.sampleDays,
      farmSuspected: badgeSignals.farmSuspected,
    },
    computedAt: now,
  }
}
