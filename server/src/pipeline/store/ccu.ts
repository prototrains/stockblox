import { and, asc, eq, gt, gte, inArray, lt, max, or, sql } from "drizzle-orm"

import { bindChunks, runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { displayableGame, games } from "@server/db/schema/games"
import { SAMPLED_INFO_MAX_AGE_MS } from "@server/pipeline/refresh-policy"
import { recordStat } from "@server/pipeline/stats"
import { ROBLOX_AGGREGATE_UNIVERSE_ID } from "@shared/games"
import { DAY_MS, utcHourStart } from "@shared/time"

const CCU_RETENTION_MS = 32 * DAY_MS
const GAME_PAGE_SIZE = 5000

interface CcuObservation {
  universeId: number
  ccu: number
}

interface CcuSweepPage {
  nextCursor: number | null
  sampled: number
}

export async function recordCcuObservations(
  observations: readonly CcuObservation[],
  observedAt: number
): Promise<void> {
  const peakByUniverseId = new Map<number, number>()
  for (const observation of observations) {
    if (observation.ccu <= 0) continue
    const recorded = peakByUniverseId.get(observation.universeId) ?? 0
    if (observation.ccu > recorded) {
      peakByUniverseId.set(observation.universeId, observation.ccu)
    }
  }
  if (peakByUniverseId.size === 0) return

  const hourTs = utcHourStart(observedAt)
  const sortedEntries = [...peakByUniverseId.entries()].toSorted(
    ([leftUniverseId], [rightUniverseId]) => leftUniverseId - rightUniverseId
  )
  for (const entryChunk of bindChunks(sortedEntries)) {
    const rows = await db
      .insert(ccuSamples)
      .values(
        entryChunk.map(([universeId, peakCcu]) => ({
          universeId,
          hourTs,
          peakCcu,
        }))
      )
      .onConflictDoUpdate({
        target: [ccuSamples.universeId, ccuSamples.hourTs],
        set: {
          peakCcu: sql`greatest(${ccuSamples.peakCcu}, excluded.peak_ccu)`,
        },
      })
      .returning({ created: sql<number>`(xmax = 0)::int` })
    recordStat.ccuSamplesAdded(
      rows.reduce((total, row) => total + row.created, 0)
    )
  }
}

export async function sampleCcuPage(
  hourTs: number,
  cursor: number
): Promise<CcuSweepPage> {
  const freshSince = Date.now() - SAMPLED_INFO_MAX_AGE_MS
  const rows = await db
    .select({
      universeId: games.universeId,
      playing: games.playing,
      visits: games.visits,
    })
    .from(games)
    .where(
      and(
        gt(games.universeId, cursor),
        or(
          and(gt(games.playing, 0), gte(games.infoFetchedAt, freshSince)),
          and(eq(games.playing, 0), gt(games.peakCcu, 0))
        )
      )
    )
    .orderBy(asc(games.universeId))
    .limit(GAME_PAGE_SIZE)
  if (rows.length === 0) return { nextCursor: null, sampled: 0 }

  const inserted = await db.transaction(async (transaction) => {
    let insertedInTransaction = 0
    for (const rowChunk of bindChunks(rows)) {
      const written = await transaction
        .insert(ccuSamples)
        .values(
          rowChunk.map((row) => ({
            universeId: row.universeId,
            hourTs,
            peakCcu: Math.max(0, row.playing),
            visits: row.visits,
          }))
        )
        .onConflictDoUpdate({
          target: [ccuSamples.universeId, ccuSamples.hourTs],
          set: {
            peakCcu: sql`greatest(${ccuSamples.peakCcu}, excluded.peak_ccu)`,
            visits: sql`greatest(coalesce(${ccuSamples.visits}, 0), excluded.visits)`,
          },
        })
        .returning({ created: sql<number>`(xmax = 0)::int` })
      insertedInTransaction += written.reduce(
        (total, row) => total + row.created,
        0
      )
    }
    return insertedInTransaction
  })
  recordStat.ccuSamplesAdded(inserted)
  return {
    nextCursor:
      rows.length < GAME_PAGE_SIZE ? null : (rows.at(-1)?.universeId ?? null),
    sampled: rows.length,
  }
}

export async function sampleGlobalCcu(hourTs: number): Promise<number> {
  const totalRows = await db
    .select({ total: sql<number>`coalesce(sum(${games.playing}), 0)::int` })
    .from(games)
    .where(displayableGame)
  const totalPlaying = totalRows[0]?.total ?? 0
  await recordCcuObservations(
    [{ universeId: ROBLOX_AGGREGATE_UNIVERSE_ID, ccu: totalPlaying }],
    hourTs
  )
  return totalPlaying
}

export async function pruneCcuSamples(): Promise<number> {
  const cutoff = Date.now() - CCU_RETENTION_MS
  const removed = await runWrite(
    db.delete(ccuSamples).where(lt(ccuSamples.hourTs, cutoff))
  )
  recordStat.ccuSamplesRemoved(removed)
  return removed
}

export async function recentCcuByUniverse(
  universeIdList: readonly number[],
  windowMs: number
): Promise<Map<number, number>> {
  const peakByUniverseId = new Map<number, number>()
  if (universeIdList.length === 0) return peakByUniverseId

  const cutoff = Date.now() - windowMs
  for (const idChunk of bindChunks(universeIdList)) {
    const rows = await db
      .select({
        universeId: ccuSamples.universeId,
        peak: max(ccuSamples.peakCcu),
      })
      .from(ccuSamples)
      .where(
        and(
          inArray(ccuSamples.universeId, idChunk),
          gte(ccuSamples.hourTs, cutoff)
        )
      )
      .groupBy(ccuSamples.universeId)
    for (const row of rows) peakByUniverseId.set(row.universeId, row.peak ?? 0)
  }
  return peakByUniverseId
}
