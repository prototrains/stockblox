import { and, inArray, isNull, ne, or, sql } from "drizzle-orm"

import { readString } from "@server/core/guards"
import { bindChunks, runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { discoveredIds } from "@server/db/schema/discovered-ids"
import { games } from "@server/db/schema/games"
import { HOT_CCU_THRESHOLD } from "@server/pipeline/refresh-policy"
import { type DiscoverySource, recordStat } from "@server/pipeline/stats"
import { recordCcuObservations } from "@server/pipeline/store/ccu"
import { priorGames } from "@server/pipeline/store/games"
import {
  markScoresStale,
  playingChanged,
  votesChanged,
} from "@server/scores/store"

export type DiscoveredGameRecord = Pick<
  typeof games.$inferSelect,
  | "universeId"
  | "rootPlaceId"
  | "name"
  | "playing"
  | "upVotes"
  | "downVotes"
  | "description"
  | "creatorId"
  | "creatorName"
  | "creatorVerified"
>

export async function recordDiscoveredIds(
  universeIdList: readonly number[],
  source: DiscoverySource
): Promise<number> {
  const uniqueIds = [...new Set(universeIdList)]
    .filter((value) => Number.isInteger(value) && value > 0)
    .toSorted((left, right) => left - right)
  if (uniqueIds.length === 0) return 0

  const firstSeenAt = Date.now()
  const inserted = await db.transaction(async (transaction) => {
    let insertedInTransaction = 0
    for (const idChunk of bindChunks(uniqueIds)) {
      insertedInTransaction += await runWrite(
        transaction
          .insert(discoveredIds)
          .values(idChunk.map((universeId) => ({ universeId, firstSeenAt })))
          .onConflictDoNothing()
      )
    }
    return insertedInTransaction
  })
  recordStat.discovered(inserted, source)
  return inserted
}

async function staleScoreIdsFor(
  records: readonly DiscoveredGameRecord[]
): Promise<number[]> {
  const priorByUniverseId = await priorGames(
    records.map((record) => record.universeId)
  )
  const staleIds: number[] = []
  for (const record of records) {
    const prior = priorByUniverseId.get(record.universeId)
    if (prior === undefined) continue
    const changed =
      playingChanged(prior.inputs.playing, record.playing) ||
      votesChanged(prior.inputs, record)
    if (changed) staleIds.push(record.universeId)
  }
  return staleIds
}

export async function upsertDiscoveredGames(
  records: readonly DiscoveredGameRecord[]
): Promise<void> {
  const byUniverseId = new Map<number, DiscoveredGameRecord>()
  for (const record of records) byUniverseId.set(record.universeId, record)
  const deduped = [...byUniverseId.values()].toSorted(
    (left, right) => left.universeId - right.universeId
  )
  if (deduped.length === 0) return

  const now = Date.now()
  const staleScoreIds = await staleScoreIdsFor(deduped)

  await db.transaction(async (transaction) => {
    for (const recordChunk of bindChunks(deduped)) {
      await transaction
        .insert(games)
        .values(
          recordChunk.map((record) => ({
            ...record,
            description: readString(record.description),
            peakCcu: Math.max(0, record.playing),
            firstPopulatedAt: now,
          }))
        )
        .onConflictDoUpdate({
          target: games.universeId,
          set: {
            name: sql`excluded.name`,
            rootPlaceId: sql`excluded.root_place_id`,
            playing: sql`excluded.playing`,
            upVotes: sql`excluded.up_votes`,
            downVotes: sql`excluded.down_votes`,
            peakCcu: sql`greatest(${games.peakCcu}, excluded.playing)`,
            description: sql`coalesce(excluded.description, ${games.description})`,
            creatorId: sql`case when excluded.creator_id > 0
              then excluded.creator_id else ${games.creatorId} end`,
            creatorName: sql`case when excluded.creator_id > 0
              then excluded.creator_name else ${games.creatorName} end`,
            creatorVerified: sql`case when excluded.creator_id > 0
              then excluded.creator_verified else ${games.creatorVerified} end`,
          },
          setWhere: sql`(${games.name}, ${games.rootPlaceId}, ${games.playing},
              ${games.upVotes}, ${games.downVotes}, ${games.description})
            is distinct from (excluded.name, excluded.root_place_id,
              excluded.playing, excluded.up_votes, excluded.down_votes,
              coalesce(excluded.description, ${games.description}))`,
        })

      const hotIds = recordChunk
        .filter((record) => record.playing >= HOT_CCU_THRESHOLD)
        .map((record) => record.universeId)
      if (hotIds.length > 0) {
        await transaction
          .update(discoveredIds)
          .set({ infoDueAt: 0 })
          .where(
            and(
              inArray(discoveredIds.universeId, hotIds),
              or(
                isNull(discoveredIds.refreshTier),
                ne(discoveredIds.refreshTier, "hot")
              )
            )
          )
      }
    }
  })

  await recordCcuObservations(
    deduped.map((record) => ({
      universeId: record.universeId,
      ccu: record.playing,
    })),
    now
  )
  await markScoresStale(staleScoreIds, now)
}
