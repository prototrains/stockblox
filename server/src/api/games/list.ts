import {
  and,
  eq,
  gte,
  isNotNull,
  lt,
  lte,
  notInArray,
  sql,
  type SQL,
} from "drizzle-orm"
import type { PgColumn } from "drizzle-orm/pg-core"

import {
  decodeListCursor,
  encodeListCursor,
  invalidCursorError,
  type ListCursor,
} from "@server/api/games/cursor"
import type { GamesListQuery } from "@server/api/games/schemas"
import { searchCondition } from "@server/api/games/search"
import {
  cardColumns,
  robloxAggregateCard,
  sparklinesFor,
  toCard,
  type CardRow,
  type GameCard,
} from "@server/api/games/service"
import {
  isDefaultFilterState,
  isScoreSort,
  normalizeFilters,
  requiresScoreRow,
  type DayRange,
  type NormalizedFilters,
  type NumericRange,
} from "@server/api/games/filters"
import { DEFAULT_PAGE_SIZE } from "@server/api/validation"
import { db } from "@server/db"
import { gameAnnotations } from "@server/db/schema/game-annotations"
import { gameScores } from "@server/db/schema/game-scores"
import { displayableGame, gameLikeRatio, games } from "@server/db/schema/games"
import type { SortDirection, SortOption } from "@shared/filters"

interface AnalyticsRow {
  createdAt: number | null
  acquisitionScore: number | null
  growthScore: number | null
  undervaluedScore: number | null
  estimatedMonthlyUsd: number | null
  priceRangeLow: number | null
  priceRangeHigh: number | null
}

interface GameListItem extends GameCard, AnalyticsRow {}

export interface GamesPage {
  items: GameListItem[]
  nextCursor: string | null
}

interface SortTarget {
  expression: SQL<number | null>
  tiebreak: SQL
  presence: SQL | null
}

interface ListRow {
  game: CardRow
  analytics: AnalyticsRow
  sortKey: number | null
}

const analyticsColumns = {
  createdAt: games.createdAt,
  acquisitionScore: gameScores.acquisitionScore,
  growthScore: gameScores.growthScore,
  undervaluedScore: gameScores.undervaluedScore,
  estimatedMonthlyUsd: gameScores.estimatedMonthlyUsd,
  priceRangeLow: gameScores.priceRangeLow,
  priceRangeHigh: gameScores.priceRangeHigh,
}

const MISSING_ANALYTICS: AnalyticsRow = {
  createdAt: null,
  acquisitionScore: null,
  growthScore: null,
  undervaluedScore: null,
  estimatedMonthlyUsd: null,
  priceRangeLow: null,
  priceRangeHigh: null,
}

function columnExpression(column: PgColumn): SQL<number | null> {
  return sql<number | null>`${column}`
}

function gameSort(column: PgColumn): SortTarget {
  return {
    expression: columnExpression(column),
    tiebreak: sql`${games.universeId}`,
    presence: null,
  }
}

function nullableGameSort(column: PgColumn): SortTarget {
  return { ...gameSort(column), presence: isNotNull(column) }
}

function scoreSort(column: PgColumn): SortTarget {
  return {
    expression: columnExpression(column),
    tiebreak: sql`${gameScores.universeId}`,
    presence: isNotNull(column),
  }
}

const SORT_TARGETS = {
  playing: gameSort(games.playing),
  peakCcu: gameSort(games.peakCcu),
  visits: gameSort(games.visits),
  favorites: gameSort(games.favoritedCount),
  votes: gameSort(games.upVotes),
  likeRatio: {
    expression: gameLikeRatio,
    tiebreak: sql`${games.universeId}`,
    presence: null,
  },
  newest: gameSort(games.firstPopulatedAt),
  created: nullableGameSort(games.createdAt),
  updated: nullableGameSort(games.updatedAt),
  acquisitionScore: scoreSort(gameScores.acquisitionScore),
  growthScore: scoreSort(gameScores.growthScore),
  undervaluedScore: scoreSort(gameScores.undervaluedScore),
  revenue: scoreSort(gameScores.estimatedMonthlyUsd),
  priceRange: scoreSort(gameScores.priceRangeHigh),
} satisfies Record<SortOption, SortTarget>

function orderTerms(target: SortTarget, direction: SortDirection): SQL[] {
  if (direction === "desc") {
    return [sql`${target.expression} desc`, sql`${target.tiebreak} desc`]
  }
  return [sql`${target.expression} asc`, sql`${target.tiebreak} asc`]
}

function keysetCondition(
  target: SortTarget,
  direction: SortDirection,
  cursor: ListCursor
): SQL {
  if (cursor.sortKey === null) throw invalidCursorError()
  return direction === "asc"
    ? sql`(${target.expression}, ${target.tiebreak}) > (${cursor.sortKey}, ${cursor.universeId})`
    : sql`(${target.expression}, ${target.tiebreak}) < (${cursor.sortKey}, ${cursor.universeId})`
}

function inclusiveRangeConditions(target: SQL, range: NumericRange): SQL[] {
  const conditions: SQL[] = []
  if (range.min !== null) conditions.push(gte(target, range.min))
  if (range.max !== null) conditions.push(lte(target, range.max))
  return conditions
}

function halfOpenRangeConditions(target: SQL, range: DayRange): SQL[] {
  const conditions: SQL[] = []
  if (range.fromMs !== null) conditions.push(gte(target, range.fromMs))
  if (range.untilMs !== null) conditions.push(lt(target, range.untilMs))
  return conditions
}

export function notIgnoredCondition(userId: string): SQL {
  return notInArray(
    games.universeId,
    db
      .select({ universeId: gameAnnotations.universeId })
      .from(gameAnnotations)
      .where(
        and(
          eq(gameAnnotations.userId, userId),
          isNotNull(gameAnnotations.ignoredAt)
        )
      )
  )
}

function filterConditions(filters: NormalizedFilters, userId: string): SQL[] {
  const conditions: SQL[] = [
    displayableGame,
    notIgnoredCondition(userId),
    ...inclusiveRangeConditions(
      columnExpression(games.playing),
      filters.ranges.playing
    ),
    ...inclusiveRangeConditions(
      columnExpression(games.peakCcu),
      filters.ranges.peakCcu
    ),
    ...inclusiveRangeConditions(
      columnExpression(games.visits),
      filters.ranges.visits
    ),
    ...inclusiveRangeConditions(
      columnExpression(games.favoritedCount),
      filters.ranges.favorites
    ),
    ...inclusiveRangeConditions(
      columnExpression(games.upVotes),
      filters.ranges.upVotes
    ),
    ...inclusiveRangeConditions(
      columnExpression(games.downVotes),
      filters.ranges.downVotes
    ),
    ...inclusiveRangeConditions(
      columnExpression(games.maxPlayers),
      filters.ranges.capacity
    ),
    ...inclusiveRangeConditions(gameLikeRatio, filters.ranges.likeRatio),
    ...halfOpenRangeConditions(
      columnExpression(games.createdAt),
      filters.days.created
    ),
    ...halfOpenRangeConditions(
      columnExpression(games.updatedAt),
      filters.days.updated
    ),
    ...inclusiveRangeConditions(
      columnExpression(gameScores.acquisitionScore),
      filters.ranges.acquisitionScore
    ),
    ...inclusiveRangeConditions(
      columnExpression(gameScores.growthScore),
      filters.ranges.growthScore
    ),
    ...inclusiveRangeConditions(
      columnExpression(gameScores.undervaluedScore),
      filters.ranges.undervaluedScore
    ),
  ]
  if (filters.search !== null) {
    conditions.push(
      searchCondition(filters.search, {
        creatorName: filters.searchCreator,
        description: filters.searchDescription,
      })
    )
  }
  if (filters.genre !== null) {
    conditions.push(eq(games.genre, filters.genre))
  }
  if (filters.creatorType !== null) {
    conditions.push(eq(games.creatorType, filters.creatorType))
  }
  if (filters.verifiedOnly) {
    conditions.push(eq(games.creatorVerified, true))
  }
  if (requiresScoreRow(filters)) {
    conditions.push(isNotNull(gameScores.universeId))
  }
  return conditions
}

async function scoreDrivenPage(
  target: SortTarget,
  conditions: SQL[],
  order: SQL[],
  limit: number
): Promise<ListRow[]> {
  return db
    .select({
      game: cardColumns,
      analytics: analyticsColumns,
      sortKey: target.expression,
    })
    .from(gameScores)
    .crossJoin(games)
    .where(and(eq(games.universeId, gameScores.universeId), ...conditions))
    .orderBy(...order)
    .limit(limit)
}

async function gameDrivenPage(
  target: SortTarget,
  conditions: SQL[],
  order: SQL[],
  limit: number
): Promise<ListRow[]> {
  return db
    .select({
      game: cardColumns,
      analytics: analyticsColumns,
      sortKey: target.expression,
    })
    .from(games)
    .leftJoin(gameScores, eq(gameScores.universeId, games.universeId))
    .where(and(...conditions))
    .orderBy(...order)
    .limit(limit)
}

export async function listGames(
  query: GamesListQuery,
  userId: string
): Promise<GamesPage> {
  const filters = normalizeFilters(query)
  const limit = query.limit ?? DEFAULT_PAGE_SIZE
  const target = SORT_TARGETS[filters.sort]
  const conditions = filterConditions(filters, userId)
  if (target.presence !== null) conditions.push(target.presence)
  if (query.cursor !== undefined) {
    conditions.push(
      keysetCondition(
        target,
        filters.sortDirection,
        decodeListCursor(query.cursor)
      )
    )
  }
  const order = orderTerms(target, filters.sortDirection)
  const rows = isScoreSort(filters.sort)
    ? await scoreDrivenPage(target, conditions, order, limit)
    : await gameDrivenPage(target, conditions, order, limit)

  const sparklines = await sparklinesFor(rows.map((row) => row.game.universeId))
  const items = rows.map((row) => ({
    ...toCard(row.game, sparklines.get(row.game.universeId) ?? []),
    ...row.analytics,
  }))
  const includeRobloxAggregate =
    query.cursor === undefined &&
    filters.sort === "playing" &&
    filters.sortDirection === "desc" &&
    isDefaultFilterState(filters)
  if (includeRobloxAggregate) {
    items.unshift({ ...(await robloxAggregateCard()), ...MISSING_ANALYTICS })
  }
  const lastRow = rows.at(-1)
  const nextCursor =
    rows.length === limit && lastRow !== undefined
      ? encodeListCursor({
          sortKey: lastRow.sortKey,
          universeId: lastRow.game.universeId,
        })
      : null
  return { items, nextCursor }
}
