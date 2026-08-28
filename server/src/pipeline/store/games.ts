import { inArray, type SQL, sql } from "drizzle-orm"

import { readString } from "@server/core/guards"
import { bindChunks, caseByKey, runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { badgeStatSamples } from "@server/db/schema/badges"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { discoveredIds } from "@server/db/schema/discovered-ids"
import {
  gameDescriptionSnapshots,
  gameUpdateEvents,
} from "@server/db/schema/game-history"
import { games } from "@server/db/schema/games"
import {
  UNIVERSE_SCOPED_TABLES,
  type UniverseScopedTable,
} from "@server/db/schema/universe-scoped"
import { recordStat } from "@server/pipeline/stats"
import { recordCcuObservations } from "@server/pipeline/store/ccu"
import {
  gameStatsChanged,
  markScoresStale,
  monetizationChanged,
  type ScoreInputSnapshot,
  votesChanged,
} from "@server/scores/store"
import type { GameImageKind } from "@shared/games"

type GameRow = typeof games.$inferSelect

export type GameUpsertRecord = Pick<
  GameRow,
  | "universeId"
  | "rootPlaceId"
  | "name"
  | "description"
  | "playing"
  | "visits"
  | "favoritedCount"
  | "maxPlayers"
  | "price"
  | "genre"
  | "primaryGenre"
  | "subgenre"
  | "vipServersAllowed"
  | "creatorId"
  | "creatorName"
  | "creatorType"
  | "creatorVerified"
  | "createdAt"
  | "updatedAt"
>

type GameUpsertRow = GameUpsertRecord & {
  peakCcu: number
  firstPopulatedAt: number
  infoFetchedAt: number
}

export type UniverseVotes = Pick<GameRow, "upVotes" | "downVotes">

export interface UniverseMonetization {
  universeId: number
  gamePassCount: number
  developerProductCount: number
}

type ComparableFields = Pick<GameRow, "description" | "updatedAt">

interface PriorGame {
  fields: ComparableFields
  inputs: ScoreInputSnapshot
}

const PURGE_STAT_RECORDERS = new Map<
  UniverseScopedTable,
  (removed: number) => void
>([
  [discoveredIds, (removed) => recordStat.discoveredPurged(removed)],
  [ccuSamples, (removed) => recordStat.ccuSamplesRemoved(removed)],
  [badgeStatSamples, (removed) => recordStat.badgeSamplesRemoved(removed)],
])

interface IdPartition {
  present: number[]
  absent: number[]
}

function partitionByPresence(
  batchIds: readonly number[],
  values: ReadonlyMap<number, unknown>
): IdPartition {
  const present: number[] = []
  const absent: number[] = []
  for (const universeId of batchIds) {
    if (values.has(universeId)) present.push(universeId)
    else absent.push(universeId)
  }
  return { present, absent }
}

function descriptionChanged(
  prior: string | null,
  next: string | null
): boolean {
  return (prior ?? "") !== (next ?? "")
}

function imageUrlColumn(kind: GameImageKind) {
  return kind === "icon" ? games.iconUrl : games.thumbnailUrl
}

function imageUpdate(kind: GameImageKind, url: SQL | null, now: number) {
  if (kind === "icon") {
    return url === null
      ? { iconFetchedAt: now }
      : { iconUrl: url, iconFetchedAt: now }
  }
  return url === null
    ? { bannerFetchedAt: now }
    : { thumbnailUrl: url, bannerFetchedAt: now }
}

export async function priorGames(
  universeIds: readonly number[]
): Promise<Map<number, PriorGame>> {
  const priorByUniverseId = new Map<number, PriorGame>()
  for (const idChunk of bindChunks(universeIds)) {
    const rows = await db
      .select({
        universeId: games.universeId,
        fields: {
          description: games.description,
          updatedAt: games.updatedAt,
        },
        inputs: {
          playing: games.playing,
          visits: games.visits,
          favoritedCount: games.favoritedCount,
          upVotes: games.upVotes,
          downVotes: games.downVotes,
          gamePassCount: games.gamePassCount,
          developerProductCount: games.developerProductCount,
        },
      })
      .from(games)
      .where(inArray(games.universeId, idChunk))
    for (const row of rows) {
      priorByUniverseId.set(row.universeId, {
        fields: row.fields,
        inputs: row.inputs,
      })
    }
  }
  return priorByUniverseId
}

export async function upsertGames(
  records: readonly GameUpsertRecord[],
  now: number
): Promise<void> {
  if (records.length === 0) return

  const sortedRecords = records.toSorted(
    (left, right) => left.universeId - right.universeId
  )
  const upsertRows: GameUpsertRow[] = []
  for (const record of sortedRecords) {
    upsertRows.push({
      ...record,
      description: readString(record.description),
      peakCcu: Math.max(0, record.playing),
      firstPopulatedAt: now,
      infoFetchedAt: now,
    })
  }
  const priorByUniverseId = await priorGames(
    upsertRows.map((record) => record.universeId)
  )
  const updateEvents: (typeof gameUpdateEvents.$inferInsert)[] = []
  const descriptionSnapshots: (typeof gameDescriptionSnapshots.$inferInsert)[] =
    []
  const staleScoreIds: number[] = []

  for (const record of upsertRows) {
    const prior = priorByUniverseId.get(record.universeId)
    if (
      record.updatedAt !== null &&
      prior?.fields.updatedAt !== record.updatedAt
    ) {
      updateEvents.push({
        universeId: record.universeId,
        updatedAt: record.updatedAt,
        observedAt: now,
      })
    }

    const description = record.description
    if (
      description !== null &&
      descriptionChanged(prior?.fields.description ?? null, description)
    ) {
      descriptionSnapshots.push({
        universeId: record.universeId,
        observedAt: now,
        description,
      })
    }

    if (prior !== undefined && gameStatsChanged(prior.inputs, record)) {
      staleScoreIds.push(record.universeId)
    }
  }

  await db.transaction(async (transaction) => {
    for (const recordChunk of bindChunks(upsertRows)) {
      await transaction
        .insert(games)
        .values(recordChunk)
        .onConflictDoUpdate({
          target: games.universeId,
          set: {
            rootPlaceId: sql`excluded.root_place_id`,
            name: sql`excluded.name`,
            description: sql`excluded.description`,
            playing: sql`excluded.playing`,
            visits: sql`excluded.visits`,
            favoritedCount: sql`excluded.favorited_count`,
            maxPlayers: sql`excluded.max_players`,
            price: sql`excluded.price`,
            genre: sql`excluded.genre`,
            primaryGenre: sql`excluded.primary_genre`,
            subgenre: sql`excluded.subgenre`,
            vipServersAllowed: sql`excluded.vip_servers_allowed`,
            creatorId: sql`excluded.creator_id`,
            creatorName: sql`excluded.creator_name`,
            creatorType: sql`excluded.creator_type`,
            creatorVerified: sql`excluded.creator_verified`,
            createdAt: sql`excluded.created_at`,
            updatedAt: sql`excluded.updated_at`,
            peakCcu: sql`greatest(${games.peakCcu}, excluded.playing)`,
            infoFetchedAt: sql`excluded.info_fetched_at`,
          },
        })
    }

    for (const eventChunk of bindChunks(updateEvents)) {
      await transaction
        .insert(gameUpdateEvents)
        .values(eventChunk)
        .onConflictDoNothing()
    }

    for (const snapshotChunk of bindChunks(descriptionSnapshots)) {
      await transaction
        .insert(gameDescriptionSnapshots)
        .values(snapshotChunk)
        .onConflictDoNothing()
    }
  })

  await recordCcuObservations(
    upsertRows.map((record) => ({
      universeId: record.universeId,
      ccu: record.playing,
    })),
    now
  )
  await markScoresStale(staleScoreIds, now)
}

export async function purgeUniverses(
  universeIdList: readonly number[]
): Promise<number> {
  if (universeIdList.length === 0) return 0
  const removedByTable = new Map<UniverseScopedTable, number>()

  await db.transaction(async (transaction) => {
    for (const idChunk of bindChunks(universeIdList)) {
      for (const table of UNIVERSE_SCOPED_TABLES) {
        const removed = await runWrite(
          transaction.delete(table).where(inArray(table.universeId, idChunk))
        )
        removedByTable.set(table, (removedByTable.get(table) ?? 0) + removed)
      }
    }
  })

  for (const [table, record] of PURGE_STAT_RECORDERS) {
    record(removedByTable.get(table) ?? 0)
  }
  return removedByTable.get(discoveredIds) ?? 0
}

export async function applyVotes(
  batchIds: readonly number[],
  votesByUniverseId: ReadonlyMap<number, UniverseVotes>,
  now: number
): Promise<void> {
  if (batchIds.length === 0) return
  const partition = partitionByPresence(batchIds, votesByUniverseId)
  const priorByUniverseId = await priorGames(partition.present)
  const changedIds = partition.present.filter((universeId) => {
    const prior = priorByUniverseId.get(universeId)
    const votes = votesByUniverseId.get(universeId)
    if (prior === undefined || votes === undefined) return false
    return votesChanged(prior.inputs, votes)
  })

  await db.transaction(async (transaction) => {
    for (const idChunk of bindChunks(partition.present)) {
      await transaction
        .update(games)
        .set({
          upVotes: caseByKey(
            games.universeId,
            games.upVotes,
            idChunk,
            (universeId) => votesByUniverseId.get(universeId)?.upVotes ?? 0
          ),
          downVotes: caseByKey(
            games.universeId,
            games.downVotes,
            idChunk,
            (universeId) => votesByUniverseId.get(universeId)?.downVotes ?? 0
          ),
          votesFetchedAt: now,
        })
        .where(inArray(games.universeId, idChunk))
    }
    for (const idChunk of bindChunks(partition.absent)) {
      await transaction
        .update(games)
        .set({ votesFetchedAt: now })
        .where(inArray(games.universeId, idChunk))
    }
  })

  await markScoresStale(changedIds, now)
}

export async function applyGameImages(
  kind: GameImageKind,
  batchIds: readonly number[],
  urlByUniverseId: ReadonlyMap<number, string>,
  now: number
): Promise<void> {
  if (batchIds.length === 0) return
  const partition = partitionByPresence(batchIds, urlByUniverseId)
  await db.transaction(async (transaction) => {
    for (const idChunk of bindChunks(partition.present)) {
      const url = caseByKey(
        games.universeId,
        imageUrlColumn(kind),
        idChunk,
        (universeId) => urlByUniverseId.get(universeId) ?? ""
      )
      await transaction
        .update(games)
        .set(imageUpdate(kind, url, now))
        .where(inArray(games.universeId, idChunk))
    }
    for (const idChunk of bindChunks(partition.absent)) {
      await transaction
        .update(games)
        .set(imageUpdate(kind, null, now))
        .where(inArray(games.universeId, idChunk))
    }
  })
}

export async function applyMonetization(
  entries: readonly UniverseMonetization[],
  now: number
): Promise<void> {
  if (entries.length === 0) return
  const byUniverseId = new Map(
    entries.map((entry) => [entry.universeId, entry] as const)
  )
  const universeIds = [...byUniverseId.keys()]
  const priorByUniverseId = await priorGames(universeIds)
  const staleScoreIds = universeIds.filter((universeId) => {
    const prior = priorByUniverseId.get(universeId)
    const entry = byUniverseId.get(universeId)
    if (prior === undefined || entry === undefined) return false
    return monetizationChanged(prior.inputs, entry)
  })

  await db.transaction(async (transaction) => {
    for (const idChunk of bindChunks(universeIds)) {
      await transaction
        .update(games)
        .set({
          gamePassCount: caseByKey(
            games.universeId,
            games.gamePassCount,
            idChunk,
            (universeId) => byUniverseId.get(universeId)?.gamePassCount ?? 0
          ),
          developerProductCount: caseByKey(
            games.universeId,
            games.developerProductCount,
            idChunk,
            (universeId) =>
              byUniverseId.get(universeId)?.developerProductCount ?? 0
          ),
          monetizationFetchedAt: now,
        })
        .where(inArray(games.universeId, idChunk))
    }
  })

  await markScoresStale(staleScoreIds, now)
}
