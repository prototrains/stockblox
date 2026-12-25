import { and, asc, eq, gte, inArray, sql } from "drizzle-orm"

import { TtlCache } from "@server/core/cache"
import { notFound, type AppError } from "@server/core/errors"
import { bindChunks } from "@server/core/pg"
import { db } from "@server/db"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { displayableGame, games } from "@server/db/schema/games"
import { ROBLOX_AGGREGATE_UNIVERSE_ID, type CcuRange } from "@shared/games"
import { DAY_MS, HOUR_MS, MINUTE_MS } from "@shared/time"

const SPARKLINE_WINDOW_MS = 48 * HOUR_MS
const CCU_STATS_WINDOW_MS = 30 * DAY_MS
const MIN_HOURLY_SAMPLES = 24
const GENRES_CACHE_KEY = "genres"
const GLOBAL_AGGREGATES_CACHE_KEY = "global"
const ROBLOX_LAUNCHED_AT_MS = Date.UTC(2006, 8, 1)
const ROBLOX_AGGREGATE_DESCRIPTION =
  "All of Roblox as one game. Every stat on this page is the live total across every indexed game, and each point of CCU history is the highest total seen in that hour."

const CCU_RANGE_MS = {
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
  "30d": 30 * DAY_MS,
} as const satisfies Record<CcuRange, number>

type GameRow = typeof games.$inferSelect

export const cardColumns = {
  universeId: games.universeId,
  rootPlaceId: games.rootPlaceId,
  name: games.name,
  genre: games.genre,
  playing: games.playing,
  visits: games.visits,
  favoritedCount: games.favoritedCount,
  upVotes: games.upVotes,
  downVotes: games.downVotes,
  creatorName: games.creatorName,
  creatorVerified: games.creatorVerified,
  iconUrl: games.iconUrl,
  thumbnailUrl: games.thumbnailUrl,
  peakCcu: games.peakCcu,
  updatedAt: games.updatedAt,
}

export type CardRow = Pick<GameRow, keyof typeof cardColumns>

export interface GameCard extends CardRow {
  likeRatio: number
  ccuSpark: number[]
  ccuTrend: number | null
}

type DetailFields = Pick<
  GameRow,
  | "description"
  | "maxPlayers"
  | "creatorId"
  | "creatorType"
  | "createdAt"
  | "price"
  | "primaryGenre"
  | "subgenre"
  | "vipServersAllowed"
  | "gamePassCount"
  | "developerProductCount"
  | "firstPopulatedAt"
>

interface CcuStats {
  peak: number
  average: number | null
  low: number
  samples: number
}

export interface GameDetail extends GameCard, DetailFields {
  lastRefreshedAt: number
  ccuStats: CcuStats
}

export interface CcuPoint {
  ts: number
  ccu: number
}

interface GlobalAggregates {
  playing: number
  visits: number
  favoritedCount: number
  upVotes: number
  downVotes: number
  peakCcu: number
}

interface CcuAggregate {
  spark: number[]
  stats: CcuStats
}

const genresCache = new TtlCache<string, string[]>({
  ttlMs: HOUR_MS,
  capacity: 1,
})

const globalAggregatesCache = new TtlCache<string, GlobalAggregates>({
  ttlMs: MINUTE_MS,
  capacity: 1,
})

async function globalAggregates(): Promise<GlobalAggregates> {
  const cached = globalAggregatesCache.get(GLOBAL_AGGREGATES_CACHE_KEY)
  if (cached !== undefined) return cached
  const [totalsRows, peakRows] = await Promise.all([
    db
      .select({
        playing: sql<number>`coalesce(sum(${games.playing}), 0)`,
        visits: sql<number>`coalesce(sum(${games.visits}), 0)::bigint`,
        favoritedCount: sql<number>`coalesce(sum(${games.favoritedCount}), 0)::bigint`,
        upVotes: sql<number>`coalesce(sum(${games.upVotes}), 0)::bigint`,
        downVotes: sql<number>`coalesce(sum(${games.downVotes}), 0)::bigint`,
      })
      .from(games)
      .where(displayableGame),
    db
      .select({ peak: sql<number>`coalesce(max(${ccuSamples.peakCcu}), 0)` })
      .from(ccuSamples)
      .where(eq(ccuSamples.universeId, ROBLOX_AGGREGATE_UNIVERSE_ID)),
  ])
  const totals = totalsRows[0]
  const aggregates: GlobalAggregates = {
    playing: totals?.playing ?? 0,
    visits: totals?.visits ?? 0,
    favoritedCount: totals?.favoritedCount ?? 0,
    upVotes: totals?.upVotes ?? 0,
    downVotes: totals?.downVotes ?? 0,
    peakCcu: Math.max(peakRows[0]?.peak ?? 0, totals?.playing ?? 0),
  }
  globalAggregatesCache.set(GLOBAL_AGGREGATES_CACHE_KEY, aggregates)
  return aggregates
}

function likeRatioOf(upVotes: number, downVotes: number): number {
  const total = upVotes + downVotes
  if (total === 0) return 0
  return upVotes / total
}

const TREND_MIN_SAMPLES = 6
const TREND_EDGE_SAMPLES = 3

function meanOf(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((total, value) => total + value, 0) / values.length
}

function trendFromSpark(spark: readonly number[]): number | null {
  if (spark.length < TREND_MIN_SAMPLES) return null
  const first = meanOf(spark.slice(0, TREND_EDGE_SAMPLES))
  const last = meanOf(spark.slice(-TREND_EDGE_SAMPLES))
  if (first === 0) return last > 0 ? 100 : null
  return ((last - first) / first) * 100
}

function lastRefreshedOf(row: GameRow): number {
  const stamps = [
    row.infoFetchedAt,
    row.votesFetchedAt,
    row.iconFetchedAt,
    row.bannerFetchedAt,
    row.monetizationFetchedAt,
  ].filter((value): value is number => value !== null)
  return stamps.length > 0 ? Math.max(...stamps) : 0
}

function detailFieldsOf(row: GameRow): DetailFields {
  const description = row.description?.trim()
  return {
    description:
      description !== undefined && description.length > 0 ? description : null,
    maxPlayers: row.maxPlayers,
    creatorId: row.creatorId,
    creatorType: row.creatorType,
    createdAt: row.createdAt,
    price: row.price,
    primaryGenre: row.primaryGenre,
    subgenre: row.subgenre,
    vipServersAllowed: row.vipServersAllowed,
    gamePassCount: row.gamePassCount,
    developerProductCount: row.developerProductCount,
    firstPopulatedAt: row.firstPopulatedAt,
  }
}

export async function sparklinesFor(
  universeIds: readonly number[]
): Promise<Map<number, number[]>> {
  const grouped = new Map<number, number[]>()
  if (universeIds.length === 0) return grouped
  const windowStart = Date.now() - SPARKLINE_WINDOW_MS
  for (const group of bindChunks(universeIds)) {
    const rows = await db
      .select({
        universeId: ccuSamples.universeId,
        peakCcu: ccuSamples.peakCcu,
      })
      .from(ccuSamples)
      .where(
        and(
          inArray(ccuSamples.universeId, group),
          gte(ccuSamples.hourTs, windowStart)
        )
      )
      .orderBy(asc(ccuSamples.hourTs))
    for (const row of rows) {
      const series = grouped.get(row.universeId) ?? []
      series.push(row.peakCcu)
      grouped.set(row.universeId, series)
    }
  }
  return grouped
}

export function toCard(row: CardRow, ccuSpark: number[]): GameCard {
  return {
    universeId: row.universeId,
    rootPlaceId: row.rootPlaceId,
    name: row.name,
    genre: row.genre,
    playing: row.playing,
    visits: row.visits,
    favoritedCount: row.favoritedCount,
    upVotes: row.upVotes,
    downVotes: row.downVotes,
    likeRatio: likeRatioOf(row.upVotes, row.downVotes),
    creatorName: row.creatorName,
    creatorVerified: row.creatorVerified,
    iconUrl: row.iconUrl,
    thumbnailUrl: row.thumbnailUrl,
    peakCcu: row.peakCcu,
    updatedAt: row.updatedAt,
    ccuSpark,
    ccuTrend: trendFromSpark(ccuSpark),
  }
}

function aggregateCard(totals: GlobalAggregates, ccuSpark: number[]): GameCard {
  return toCard(
    {
      universeId: ROBLOX_AGGREGATE_UNIVERSE_ID,
      rootPlaceId: 0,
      name: "Roblox",
      genre: "Platform",
      playing: totals.playing,
      visits: totals.visits,
      favoritedCount: totals.favoritedCount,
      upVotes: totals.upVotes,
      downVotes: totals.downVotes,
      creatorName: "Roblox",
      creatorVerified: true,
      iconUrl: null,
      thumbnailUrl: null,
      peakCcu: totals.peakCcu,
      updatedAt: null,
    },
    ccuSpark
  )
}

export async function robloxAggregateCard(): Promise<GameCard> {
  const [totals, sparklines] = await Promise.all([
    globalAggregates(),
    sparklinesFor([ROBLOX_AGGREGATE_UNIVERSE_ID]),
  ])
  return aggregateCard(
    totals,
    sparklines.get(ROBLOX_AGGREGATE_UNIVERSE_ID) ?? []
  )
}

async function robloxAggregateDetail(): Promise<GameDetail> {
  const [totals, ccu] = await Promise.all([
    globalAggregates(),
    ccuAggregateFor(ROBLOX_AGGREGATE_UNIVERSE_ID),
  ])
  return {
    ...aggregateCard(totals, ccu.spark),
    description: ROBLOX_AGGREGATE_DESCRIPTION,
    maxPlayers: 0,
    creatorId: 0,
    creatorType: "Group",
    createdAt: ROBLOX_LAUNCHED_AT_MS,
    price: null,
    primaryGenre: null,
    subgenre: null,
    vipServersAllowed: null,
    gamePassCount: null,
    developerProductCount: null,
    firstPopulatedAt: ROBLOX_LAUNCHED_AT_MS,
    lastRefreshedAt: Date.now(),
    ccuStats: ccu.stats,
  }
}

export async function getGamesByIds(
  universeIds: readonly number[]
): Promise<GameCard[]> {
  if (universeIds.length === 0) return []
  const rows: CardRow[] = []
  for (const group of bindChunks(universeIds)) {
    rows.push(
      ...(await db
        .select(cardColumns)
        .from(games)
        .where(inArray(games.universeId, group)))
    )
  }
  const sparklines = await sparklinesFor(rows.map((row) => row.universeId))
  const byUniverseId = new Map(rows.map((row) => [row.universeId, row]))
  const ordered: GameCard[] = []
  for (const universeId of universeIds) {
    const row = byUniverseId.get(universeId)
    if (row !== undefined) {
      ordered.push(toCard(row, sparklines.get(universeId) ?? []))
    }
  }
  return ordered
}

function notIndexedGame(universeId: number): AppError<"NOT_FOUND"> {
  return notFound(`No indexed game with universe id ${universeId}.`)
}

export async function assertGameExists(universeId: number): Promise<void> {
  const rows = await db
    .select({ universeId: games.universeId })
    .from(games)
    .where(eq(games.universeId, universeId))
  if (rows[0] === undefined) throw notIndexedGame(universeId)
}

export async function requireGameRow(universeId: number): Promise<GameRow> {
  const rows = await db
    .select()
    .from(games)
    .where(eq(games.universeId, universeId))
  const row = rows[0]
  if (row === undefined) throw notIndexedGame(universeId)
  return row
}

async function ccuAggregateFor(universeId: number): Promise<CcuAggregate> {
  const now = Date.now()
  const rows = await db
    .select({ hourTs: ccuSamples.hourTs, peakCcu: ccuSamples.peakCcu })
    .from(ccuSamples)
    .where(
      and(
        eq(ccuSamples.universeId, universeId),
        gte(ccuSamples.hourTs, now - CCU_STATS_WINDOW_MS)
      )
    )
    .orderBy(asc(ccuSamples.hourTs))
  if (rows.length === 0) {
    return {
      spark: [],
      stats: { peak: 0, average: null, low: 0, samples: 0 },
    }
  }
  const sparkWindowStart = now - SPARKLINE_WINDOW_MS
  const spark: number[] = []
  let peak = 0
  let low = Number.POSITIVE_INFINITY
  for (const row of rows) {
    if (row.peakCcu > peak) peak = row.peakCcu
    if (row.peakCcu < low) low = row.peakCcu
    if (row.hourTs >= sparkWindowStart) spark.push(row.peakCcu)
  }
  return {
    spark,
    stats: {
      peak,
      average:
        spark.length < MIN_HOURLY_SAMPLES ? null : Math.round(meanOf(spark)),
      low,
      samples: rows.length,
    },
  }
}

export async function getGame(universeId: number): Promise<GameDetail> {
  if (universeId === ROBLOX_AGGREGATE_UNIVERSE_ID) {
    return robloxAggregateDetail()
  }
  const row = await requireGameRow(universeId)
  const ccu = await ccuAggregateFor(universeId)
  return {
    ...toCard(row, ccu.spark),
    ...detailFieldsOf(row),
    lastRefreshedAt: lastRefreshedOf(row),
    ccuStats: ccu.stats,
  }
}

export async function getGenres(): Promise<string[]> {
  const cached = genresCache.get(GENRES_CACHE_KEY)
  if (cached !== undefined) return cached
  const rows = await db.selectDistinct({ genre: games.genre }).from(games)
  const values = rows
    .map((row) => row.genre)
    .filter((genre) => genre.length > 0)
    .toSorted((left, right) => left.localeCompare(right))
  genresCache.set(GENRES_CACHE_KEY, values)
  return values
}

export async function getCcuHistory(
  universeId: number,
  range: CcuRange
): Promise<CcuPoint[]> {
  const windowStart = Date.now() - CCU_RANGE_MS[range]
  return db
    .select({ ts: ccuSamples.hourTs, ccu: ccuSamples.peakCcu })
    .from(ccuSamples)
    .where(
      and(
        eq(ccuSamples.universeId, universeId),
        gte(ccuSamples.hourTs, windowStart)
      )
    )
    .orderBy(asc(ccuSamples.hourTs))
}
