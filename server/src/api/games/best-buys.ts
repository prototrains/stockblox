import {
  and,
  eq,
  gt,
  gte,
  isNotNull,
  isNull,
  lt,
  lte,
  sql,
  type SQL,
} from "drizzle-orm"

import {
  decodeListCursor,
  encodeListCursor,
  invalidCursorError,
} from "@server/api/games/cursor"
import { notIgnoredCondition } from "@server/api/games/list"
import type { BestBuysQuery } from "@server/api/games/schemas"
import {
  cardColumns,
  sparklinesFor,
  toCard,
  type GameCard,
} from "@server/api/games/service"
import { DEFAULT_PAGE_SIZE } from "@server/api/validation"
import { db } from "@server/db"
import { gameScores } from "@server/db/schema/game-scores"
import { displayableGame, games } from "@server/db/schema/games"
import {
  bestBuyEvidence,
  bestBuyRank,
  evidenceConfidence,
  MAX_LISTED_RISK_SCORE,
  MIN_OBSERVED_DAYS,
  MIN_VOTES,
} from "@server/scores/best-buys"
import { BUY_SCORE, investmentRatingFor } from "@server/scores/engine"
import type { InvestmentRating } from "@shared/insights"
import {
  BEST_BUY_PRICE_BRACKETS,
  type BestBuyTier,
  type EstimateConfidence,
} from "@shared/scores"
import { DAY_MS, utcDayStart } from "@shared/time"

interface BestBuyCard extends GameCard {
  acquisitionScore: number
  growthScore: number | null
  investmentRating: InvestmentRating
  estimatedMonthlyUsd: number
  priceRangeLow: number
  priceRangeHigh: number
  evidence: EstimateConfidence
  observedDays: number
}

export interface BestBuysPage {
  items: BestBuyCard[]
  nextCursor: string | null
}

function bracketConditions(tier: BestBuyTier): SQL[] {
  const bracket = BEST_BUY_PRICE_BRACKETS[tier]
  const conditions: SQL[] = [gt(gameScores.priceRangeHigh, 0)]
  if (bracket.minUsd > 0) {
    conditions.push(gte(gameScores.priceRangeHigh, bracket.minUsd))
  }
  if (bracket.maxUsd !== null) {
    conditions.push(lt(gameScores.priceRangeHigh, bracket.maxUsd))
  }
  return conditions
}

export async function listBestBuys(
  query: BestBuysQuery,
  userId: string
): Promise<BestBuysPage> {
  const dayStart = utcDayStart(Date.now())
  const limit = query.limit ?? DEFAULT_PAGE_SIZE
  const evidence = bestBuyEvidence(dayStart)
  const rank = bestBuyRank(evidence)
  const conditions: SQL[] = [
    eq(games.universeId, gameScores.universeId),
    displayableGame,
    notIgnoredCondition(userId),
    isNull(gameScores.staleAt),
    gte(gameScores.acquisitionScore, BUY_SCORE),
    lte(gameScores.riskScore, MAX_LISTED_RISK_SCORE),
    isNotNull(gameScores.estimatedDau),
    lte(games.firstPopulatedAt, dayStart - MIN_OBSERVED_DAYS * DAY_MS),
    gte(sql`${games.upVotes} + ${games.downVotes}`, MIN_VOTES),
    ...bracketConditions(query.tier),
  ]
  if (query.cursor !== undefined) {
    const cursor = decodeListCursor(query.cursor)
    if (cursor.sortKey === null) throw invalidCursorError()
    conditions.push(
      sql`(${rank}, ${gameScores.universeId}) < (${cursor.sortKey}, ${cursor.universeId})`
    )
  }

  const rows = await db
    .select({
      game: cardColumns,
      firstPopulatedAt: games.firstPopulatedAt,
      acquisitionScore: sql<number>`${gameScores.acquisitionScore}`,
      growthScore: gameScores.growthScore,
      estimatedMonthlyUsd: sql<number>`${gameScores.estimatedMonthlyUsd}`,
      priceRangeLow: sql<number>`${gameScores.priceRangeLow}`,
      priceRangeHigh: sql<number>`${gameScores.priceRangeHigh}`,
      evidence,
      rank,
    })
    .from(gameScores)
    .crossJoin(games)
    .where(and(...conditions))
    .orderBy(sql`${rank} desc`, sql`${gameScores.universeId} desc`)
    .limit(limit)

  const sparklines = await sparklinesFor(rows.map((row) => row.game.universeId))
  const items = rows.map((row) => ({
    ...toCard(row.game, sparklines.get(row.game.universeId) ?? []),
    acquisitionScore: row.acquisitionScore,
    growthScore: row.growthScore,
    investmentRating: investmentRatingFor(row.acquisitionScore),
    estimatedMonthlyUsd: row.estimatedMonthlyUsd,
    priceRangeLow: row.priceRangeLow,
    priceRangeHigh: row.priceRangeHigh,
    evidence: evidenceConfidence(row.evidence),
    observedDays: Math.floor((dayStart - row.firstPopulatedAt) / DAY_MS),
  }))
  const lastRow = rows.at(-1)
  const nextCursor =
    rows.length === limit && lastRow !== undefined
      ? encodeListCursor({
          sortKey: lastRow.rank,
          universeId: lastRow.game.universeId,
        })
      : null
  return { items, nextCursor }
}
