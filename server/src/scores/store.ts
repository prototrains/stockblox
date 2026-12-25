import { and, asc, eq, gt, inArray, isNotNull, isNull, lte } from "drizzle-orm"

import { bindChunks, runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { gameScoreDetails } from "@server/db/schema/game-score-details"
import { gameScores } from "@server/db/schema/game-scores"
import { games } from "@server/db/schema/games"
import type { ScoreResult } from "@server/scores/engine"

type GameRow = typeof games.$inferSelect
type ScoreRowValues = Omit<typeof gameScores.$inferInsert, "universeId">

export type ScoreInputSnapshot = Pick<
  GameRow,
  | "playing"
  | "visits"
  | "favoritedCount"
  | "upVotes"
  | "downVotes"
  | "gamePassCount"
  | "developerProductCount"
>

type GameStatsInputs = Pick<
  ScoreInputSnapshot,
  "playing" | "visits" | "favoritedCount"
>

type VoteInputs = Pick<ScoreInputSnapshot, "upVotes" | "downVotes">

type MonetizationInputs = Pick<
  ScoreInputSnapshot,
  "gamePassCount" | "developerProductCount"
>

const PLAYING_CHANGE_RATIO = 0.1
const PLAYING_CHANGE_FLOOR = 5
const VISITS_CHANGE_RATIO = 0.01
const FAVORITES_CHANGE_RATIO = 0.02

function relativeChange(prior: number, next: number): number {
  return Math.abs(next - prior) / Math.max(prior, 1)
}

export function playingChanged(prior: number, next: number): boolean {
  return (
    relativeChange(prior, next) >= PLAYING_CHANGE_RATIO &&
    Math.abs(next - prior) >= PLAYING_CHANGE_FLOOR
  )
}

export function gameStatsChanged(
  prior: GameStatsInputs,
  next: GameStatsInputs
): boolean {
  if (playingChanged(prior.playing, next.playing)) return true
  if (relativeChange(prior.visits, next.visits) >= VISITS_CHANGE_RATIO) {
    return true
  }
  return (
    relativeChange(prior.favoritedCount, next.favoritedCount) >=
    FAVORITES_CHANGE_RATIO
  )
}

export function votesChanged(prior: VoteInputs, next: VoteInputs): boolean {
  return next.upVotes !== prior.upVotes || next.downVotes !== prior.downVotes
}

export function monetizationChanged(
  prior: MonetizationInputs,
  next: MonetizationInputs
): boolean {
  return (
    next.gamePassCount !== prior.gamePassCount ||
    next.developerProductCount !== prior.developerProductCount
  )
}

export async function markScoresStale(
  universeIds: readonly number[],
  now: number
): Promise<number> {
  let marked = 0
  for (const idChunk of bindChunks(universeIds)) {
    marked += await runWrite(
      db
        .update(gameScores)
        .set({ staleAt: now })
        .where(
          and(
            inArray(gameScores.universeId, idChunk),
            isNull(gameScores.staleAt)
          )
        )
    )
  }
  return marked
}

export async function nextStaleScoreCandidates(
  limit: number,
  now: number
): Promise<number[]> {
  const rows = await db
    .select({ universeId: gameScores.universeId })
    .from(gameScores)
    .where(and(isNotNull(gameScores.staleAt), lte(gameScores.staleAt, now)))
    .orderBy(gameScores.staleAt)
    .limit(limit)
  return rows.map((row) => row.universeId)
}

export async function nextUnscoredGames(
  limit: number,
  afterUniverseId: number
): Promise<number[]> {
  const rows = await db
    .select({ universeId: games.universeId })
    .from(games)
    .leftJoin(gameScores, eq(gameScores.universeId, games.universeId))
    .where(
      and(
        gt(games.universeId, afterUniverseId),
        isNotNull(games.infoFetchedAt),
        isNull(gameScores.universeId)
      )
    )
    .orderBy(asc(games.universeId))
    .limit(limit)
  return rows.map((row) => row.universeId)
}

export async function gameRowsFor(
  universeIds: readonly number[]
): Promise<GameRow[]> {
  const rows: GameRow[] = []
  for (const idChunk of bindChunks(universeIds)) {
    rows.push(
      ...(await db
        .select()
        .from(games)
        .where(inArray(games.universeId, idChunk)))
    )
  }
  return rows
}

export async function persistScore(
  universeId: number,
  score: ScoreResult
): Promise<void> {
  const dau = score.inferredAnalytics.dau
  const retention = score.inferredAnalytics.retention
  const values: ScoreRowValues = {
    acquisitionScore: score.acquisitionScore,
    growthScore: score.growthScore,
    undervaluedScore: score.undervaluedScore,
    engagementScore: score.engagementScore,
    activityScore: score.activityScore,
    monetizationScore: score.monetizationScore,
    riskScore: score.riskScore,
    estimatedMonthlyUsd: score.estimatedMonthlyUsd,
    estimatedSessionMinutes: score.estimatedSessionMinutes,
    valuationTier: score.valuationTier,
    priceRangeLow: score.priceRangeLow,
    priceRangeHigh: score.priceRangeHigh,
    estimatedDau: dau?.estimate ?? null,
    estimatedDauLow: dau?.low ?? null,
    estimatedDauHigh: dau?.high ?? null,
    dauConfidence: dau?.confidence ?? null,
    estimatedNewPlayersPerDay: score.inferredAnalytics.newPlayersPerDay,
    retentionD1Pct: retention?.d1Pct ?? null,
    retentionD7Pct: retention?.d7Pct ?? null,
    retentionD30Pct: retention?.d30Pct ?? null,
    retentionConfidence: retention?.confidence ?? null,
    computedAt: score.computedAt,
    staleAt: null,
  }
  const details = { computedAt: score.computedAt, result: score }
  await db.transaction(async (transaction) => {
    await transaction
      .insert(gameScores)
      .values({ universeId, ...values })
      .onConflictDoUpdate({ target: gameScores.universeId, set: values })
    await transaction
      .insert(gameScoreDetails)
      .values({ universeId, ...details })
      .onConflictDoUpdate({
        target: gameScoreDetails.universeId,
        set: details,
      })
  })
}

export async function currentScoreDetails(
  universeId: number
): Promise<ScoreResult | null> {
  const rows = await db
    .select({ result: gameScoreDetails.result })
    .from(gameScoreDetails)
    .innerJoin(
      gameScores,
      and(
        eq(gameScores.universeId, gameScoreDetails.universeId),
        eq(gameScores.computedAt, gameScoreDetails.computedAt)
      )
    )
    .where(
      and(
        eq(gameScoreDetails.universeId, universeId),
        isNull(gameScores.staleAt)
      )
    )
  return rows[0]?.result ?? null
}
