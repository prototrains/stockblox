import { and, desc, eq, ne, sql } from "drizzle-orm"

import { requireGameRow } from "@server/api/games/service"
import { db } from "@server/db"
import { gameScores } from "@server/db/schema/game-scores"
import { displayableGame, games } from "@server/db/schema/games"

const PORTFOLIO_LIMIT = 12

interface PortfolioEntry {
  universeId: number
  name: string
  iconUrl: string | null
  playing: number
  visits: number
  estimatedMonthlyUsd: number | null
  acquisitionScore: number | null
}

export interface CreatorPortfolio {
  creatorId: number
  creatorName: string
  creatorType: string
  gameCount: number
  totalPlaying: number
  totalVisits: number
  totalEstimatedMonthlyUsd: number
  entries: PortfolioEntry[]
}

export async function getCreatorPortfolio(
  universeId: number
): Promise<CreatorPortfolio | null> {
  const game = await requireGameRow(universeId)
  if (game.creatorId <= 0) return null

  const sameCreator = and(
    eq(games.creatorId, game.creatorId),
    eq(games.creatorType, game.creatorType),
    displayableGame
  )

  const totalsRows = await db
    .select({
      gameCount: sql<number>`count(*)::int`,
      totalPlaying: sql<number>`coalesce(sum(${games.playing}), 0)::int`,
      totalVisits: sql<number>`coalesce(sum(${games.visits}), 0)::bigint`,
      totalEstimatedMonthlyUsd: sql<number>`coalesce(sum(${gameScores.estimatedMonthlyUsd}), 0)::bigint`,
    })
    .from(games)
    .leftJoin(gameScores, eq(gameScores.universeId, games.universeId))
    .where(sameCreator)
  const totals = totalsRows[0]
  if (totals === undefined || totals.gameCount <= 1) return null

  const entries = await db
    .select({
      universeId: games.universeId,
      name: games.name,
      iconUrl: games.iconUrl,
      playing: games.playing,
      visits: games.visits,
      estimatedMonthlyUsd: gameScores.estimatedMonthlyUsd,
      acquisitionScore: gameScores.acquisitionScore,
    })
    .from(games)
    .leftJoin(gameScores, eq(gameScores.universeId, games.universeId))
    .where(and(sameCreator, ne(games.universeId, universeId)))
    .orderBy(desc(games.playing))
    .limit(PORTFOLIO_LIMIT)

  return {
    creatorId: game.creatorId,
    creatorName: game.creatorName,
    creatorType: game.creatorType,
    gameCount: totals.gameCount,
    totalPlaying: totals.totalPlaying,
    totalVisits: totals.totalVisits,
    totalEstimatedMonthlyUsd: totals.totalEstimatedMonthlyUsd,
    entries,
  }
}
