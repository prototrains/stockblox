import { desc, eq } from "drizzle-orm"

import { requireGameRow } from "@server/api/games/service"
import { TtlCache } from "@server/core/cache"
import { db } from "@server/db"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import type { games } from "@server/db/schema/games"
import { gameScores } from "@server/db/schema/game-scores"
import { computeScore, type ScoreResult } from "@server/scores/engine"
import { currentScoreDetails, persistScore } from "@server/scores/store"
import { HOUR_MS } from "@shared/time"

const SCORE_CACHE_TTL_MS = HOUR_MS
const SCORE_CACHE_CAPACITY = 5000

type GameRow = typeof games.$inferSelect

interface CachedScore {
  inputKey: string
  result: ScoreResult
}

const scoreCache = new TtlCache<number, CachedScore>({
  ttlMs: SCORE_CACHE_TTL_MS,
  capacity: SCORE_CACHE_CAPACITY,
})

async function latestCcuHourTs(universeId: number): Promise<number> {
  const rows = await db
    .select({ hourTs: ccuSamples.hourTs })
    .from(ccuSamples)
    .where(eq(ccuSamples.universeId, universeId))
    .orderBy(desc(ccuSamples.hourTs))
    .limit(1)
  return rows[0]?.hourTs ?? 0
}

function scoreInputKey(game: GameRow, latestHourTs: number): string {
  return [
    game.universeId,
    game.infoFetchedAt ?? 0,
    game.votesFetchedAt ?? 0,
    game.monetizationFetchedAt ?? 0,
    game.playing,
    game.visits,
    game.favoritedCount,
    game.upVotes,
    game.downVotes,
    game.updatedAt ?? 0,
    latestHourTs,
  ].join(":")
}

async function hasScoreRow(universeId: number): Promise<boolean> {
  const rows = await db
    .select({ universeId: gameScores.universeId })
    .from(gameScores)
    .where(eq(gameScores.universeId, universeId))
  return rows[0] !== undefined
}

export async function getScore(universeId: number): Promise<ScoreResult> {
  const game = await requireGameRow(universeId)
  const stored = await currentScoreDetails(universeId)
  if (stored !== null) return stored
  const inputKey = scoreInputKey(game, await latestCcuHourTs(universeId))
  const cached = scoreCache.get(universeId)
  if (cached?.inputKey === inputKey) return cached.result
  const result = await computeScore(game, Date.now())
  if (!(await hasScoreRow(universeId))) await persistScore(universeId, result)
  scoreCache.set(universeId, { inputKey, result })
  return result
}
