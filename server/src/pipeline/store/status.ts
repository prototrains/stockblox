import { count, sql } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

import { db } from "@server/db"
import {
  discoveredIds,
  type RefreshTier,
} from "@server/db/schema/discovered-ids"
import { displayableGame, games } from "@server/db/schema/games"
import { STAT_TOTALS_ID, statTotals } from "@server/db/schema/stat-totals"

type RefreshTierCounts = Record<RefreshTier | "unclassified", number>

export interface EnrichmentAggregates {
  games: number
  info: number
  votes: number
  icon: number
  banner: number
  indexed: number
  totalPlaying: number
}

function countFetched(column: AnyPgColumn) {
  return sql<number>`count(*) filter (where ${column} is not null)`
}

export async function refreshTierCounts(): Promise<RefreshTierCounts> {
  const counts: RefreshTierCounts = {
    hot: 0,
    normal: 0,
    cold: 0,
    unclassified: 0,
  }
  const rows = await db
    .select({ tier: discoveredIds.refreshTier, tierCount: count() })
    .from(discoveredIds)
    .groupBy(discoveredIds.refreshTier)
  for (const row of rows) {
    counts[row.tier ?? "unclassified"] = row.tierCount
  }
  return counts
}

export async function enrichmentAggregates(): Promise<EnrichmentAggregates> {
  const rows = await db
    .select({
      games: count(),
      info: countFetched(games.infoFetchedAt),
      votes: countFetched(games.votesFetchedAt),
      icon: countFetched(games.iconFetchedAt),
      banner: countFetched(games.bannerFetchedAt),
      indexed: sql<number>`count(*) filter (where ${displayableGame})`,
      totalPlaying: sql<number>`coalesce(sum(${games.playing}) filter (where ${displayableGame}), 0)::int`,
    })
    .from(games)
  return (
    rows[0] ?? {
      games: 0,
      info: 0,
      votes: 0,
      icon: 0,
      banner: 0,
      indexed: 0,
      totalPlaying: 0,
    }
  )
}

export async function persistStatTotals(
  aggregates: EnrichmentAggregates,
  ccuSampleCount: number
): Promise<void> {
  const totals = {
    indexed: aggregates.indexed,
    totalPlaying: aggregates.totalPlaying,
    ccuSamples: ccuSampleCount,
  }
  await db
    .insert(statTotals)
    .values({ id: STAT_TOTALS_ID, ...totals })
    .onConflictDoUpdate({ target: statTotals.id, set: totals })
}
