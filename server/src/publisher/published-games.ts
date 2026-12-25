import { and, eq, gt, inArray, lt, type SQL, sql } from "drizzle-orm"
import { union } from "drizzle-orm/pg-core"

import { bindChunks, idSet } from "@server/core/pg"
import { db } from "@server/db"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { contactLookups } from "@server/db/schema/contact-lookups"
import { folderItems } from "@server/db/schema/folders"
import { gameAnnotations } from "@server/db/schema/game-annotations"
import {
  gameDailySnapshots,
  gameDescriptionSnapshots,
} from "@server/db/schema/game-history"
import { gameScoreDetails } from "@server/db/schema/game-score-details"
import { gameScores } from "@server/db/schema/game-scores"
import { displayableGame, games } from "@server/db/schema/games"
import { insightArtifacts } from "@server/db/schema/insight-artifacts"
import { offers } from "@server/db/schema/offers"
import { publishedGames } from "@server/db/schema/published-games"
import type { HostedDatabase } from "@server/publisher/hosted"
import { copyRows, selectList } from "@server/publisher/transfer"
import { DAY_MS, HOUR_MS } from "@shared/time"

const HOSTED_GAME_LIMIT = 60_000
const ACTIVE_PLAYING_FLOOR = 10
const PLAYING_CHANGE_RATIO = 0.1
const PLAYING_CHANGE_FLOOR = 3
const FULL_REFRESH_MS = DAY_MS
const SCORE_REFRESH_MS = 3 * HOUR_MS
const REMOVAL_GRACE_MS = 3 * DAY_MS
const MIN_COLLECTOR_SHARE = 0.9

const HOSTED_GAME_TABLES = [
  ccuSamples,
  gameDailySnapshots,
  gameDescriptionSnapshots,
  games,
] as const

interface UniverseRow extends Record<string, unknown> {
  universeId: number
}

export async function pinnedGameIds(hosted: HostedDatabase): Promise<number[]> {
  const rows = await union(
    hosted.select({ universeId: folderItems.universeId }).from(folderItems),
    hosted
      .select({ universeId: gameAnnotations.universeId })
      .from(gameAnnotations),
    hosted.select({ universeId: offers.universeId }).from(offers),
    hosted
      .select({ universeId: insightArtifacts.universeId })
      .from(insightArtifacts),
    hosted
      .select({ universeId: contactLookups.universeId })
      .from(contactLookups)
  )
  return rows.map((row) => row.universeId)
}

async function gameSetFingerprint(
  database: Pick<HostedDatabase, "execute">,
  table: typeof games | typeof publishedGames
): Promise<string> {
  const rows = await database.execute<{ fingerprint: string }>(
    sql`select concat(count(*), ':', sum(${table.universeId})) as fingerprint
      from ${table}`
  )
  return rows[0]?.fingerprint ?? ""
}

export async function reconcilePublishedGames(
  hosted: HostedDatabase
): Promise<boolean> {
  const [hostedSet, trackedSet] = await Promise.all([
    gameSetFingerprint(hosted, games),
    gameSetFingerprint(db, publishedGames),
  ])
  if (hostedSet === trackedSet) return false

  const [hostedRows, trackedRows] = await Promise.all([
    hosted
      .select({ universeId: games.universeId, playing: games.playing })
      .from(games),
    db.select({ universeId: publishedGames.universeId }).from(publishedGames),
  ])
  const hostedIds = new Set(hostedRows.map((row) => row.universeId))
  const missingIds = trackedRows
    .map((row) => row.universeId)
    .filter((universeId) => !hostedIds.has(universeId))
  await db.transaction(async (transaction) => {
    for (const idChunk of bindChunks(missingIds)) {
      await transaction
        .delete(publishedGames)
        .where(inArray(publishedGames.universeId, idChunk))
    }
    for (const rowChunk of bindChunks(hostedRows)) {
      await transaction
        .insert(publishedGames)
        .values(
          rowChunk.map(({ universeId, playing }) => ({
            universeId,
            playing,
            pushedAt: 0,
          }))
        )
        .onConflictDoNothing()
    }
  })
  return true
}

function wantedGames(pinnedIds: readonly number[]): SQL {
  const ranked = sql`(select ${games.universeId} from ${games}
    where ${displayableGame}
    order by (${games.playing} >= ${ACTIVE_PLAYING_FLOOR}) desc,
      ${games.visits} desc
    limit ${HOSTED_GAME_LIMIT})`
  return sql`${ranked} union select ${games.universeId} from ${games}
    where ${games.universeId} in ${idSet(pinnedIds)}`
}

export async function assertCollectorIsComplete(
  pinnedIds: readonly number[]
): Promise<void> {
  const rows = await db.execute<{ wanted: number }>(
    sql`select count(*)::int as wanted
      from (${wantedGames(pinnedIds)}) wanted_games`
  )
  const wanted = rows[0]?.wanted ?? 0
  const published = await db.$count(publishedGames)
  const expected = Math.min(published, HOSTED_GAME_LIMIT) * MIN_COLLECTOR_SHARE
  if (wanted >= expected) return
  throw new Error(
    `The collector has ${wanted} games to publish and the site has ${published}; publishing would remove most of them`
  )
}

export async function removeUnwantedGames(
  hosted: HostedDatabase,
  pinnedIds: readonly number[],
  now: number
): Promise<number> {
  const rows = await db.execute<UniverseRow>(
    sql`select ${publishedGames.universeId} as "universeId"
      from ${publishedGames}
      where ${publishedGames.universeId} not in (${wantedGames(pinnedIds)})
        and (${publishedGames.pushedAt} < ${now - REMOVAL_GRACE_MS}
          or not exists (select 1 from ${games}
            where ${eq(games.universeId, publishedGames.universeId)}))`
  )
  const pinned = new Set(pinnedIds)
  const removableIds = rows
    .map((row) => row.universeId)
    .filter((universeId) => !pinned.has(universeId))
  for (const idChunk of bindChunks(removableIds)) {
    await hosted.transaction(async (transaction) => {
      for (const table of HOSTED_GAME_TABLES) {
        await transaction
          .delete(table)
          .where(inArray(table.universeId, idChunk))
      }
    })
    await db
      .delete(publishedGames)
      .where(inArray(publishedGames.universeId, idChunk))
  }
  return removableIds.length
}

export async function pushGames(
  hosted: HostedDatabase,
  pinnedIds: readonly number[],
  now: number
): Promise<number> {
  const candidates = await db.execute<UniverseRow>(
    sql`select ${games.universeId} as "universeId"
      from ${games}
      left join ${publishedGames}
        on ${eq(publishedGames.universeId, games.universeId)}
      where ${games.universeId} in (${wantedGames(pinnedIds)})
        and (${publishedGames.universeId} is null
          or abs(${games.playing} - ${publishedGames.playing}) >=
            greatest(${PLAYING_CHANGE_FLOOR}::double precision,
              ${publishedGames.playing} * ${PLAYING_CHANGE_RATIO}::double precision)
          or (${publishedGames.pushedAt} < ${now - FULL_REFRESH_MS}
            and ${games.infoFetchedAt} > ${publishedGames.pushedAt}))
      order by ${games.universeId}`
  )
  let pushed = 0
  for (const idChunk of bindChunks(candidates.map((row) => row.universeId))) {
    const marks = db
      .select({
        universeId: games.universeId,
        playing: games.playing,
        pushedAt: sql<number>`${now}::bigint`.as("pushed_at"),
        scorePushedAt: sql<number>`0::bigint`.as("score_pushed_at"),
      })
      .from(games)
      .where(inArray(games.universeId, idChunk))
    pushed += await copyRows(
      hosted,
      games,
      sql`select ${selectList(games)} from ${games}
        where ${inArray(games.universeId, idChunk)}`
    )
    await db
      .insert(publishedGames)
      .select(marks)
      .onConflictDoUpdate({
        target: publishedGames.universeId,
        set: {
          playing: sql`excluded.playing`,
          pushedAt: sql`excluded.pushed_at`,
        },
      })
  }
  return pushed
}

export async function pushScores(
  hosted: HostedDatabase,
  now: number
): Promise<number> {
  const candidates = await db
    .select({ universeId: gameScores.universeId })
    .from(gameScores)
    .innerJoin(
      publishedGames,
      eq(publishedGames.universeId, gameScores.universeId)
    )
    .where(
      and(
        gt(gameScores.computedAt, publishedGames.scorePushedAt),
        lt(publishedGames.scorePushedAt, now - SCORE_REFRESH_MS)
      )
    )
    .orderBy(gameScores.universeId)
  let pushed = 0
  for (const idChunk of bindChunks(candidates.map((row) => row.universeId))) {
    pushed += await copyRows(
      hosted,
      gameScores,
      sql`select ${selectList(gameScores, { stale_at: sql`null::bigint` })}
        from ${gameScores}
        where ${inArray(gameScores.universeId, idChunk)}`
    )
    await copyRows(
      hosted,
      gameScoreDetails,
      sql`select ${selectList(gameScoreDetails)}
        from ${gameScoreDetails}
        where ${inArray(gameScoreDetails.universeId, idChunk)}`
    )
    await db
      .update(publishedGames)
      .set({ scorePushedAt: now })
      .where(inArray(publishedGames.universeId, idChunk))
  }
  return pushed
}
