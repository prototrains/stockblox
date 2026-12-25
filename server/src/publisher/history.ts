import {
  and,
  asc,
  eq,
  exists,
  gt,
  gte,
  lt,
  max,
  ne,
  not,
  or,
  type SQL,
  sql,
} from "drizzle-orm"
import { alias, type PgColumn } from "drizzle-orm/pg-core"

import { idSet, runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import {
  gameDailySnapshots,
  gameDescriptionSnapshots,
} from "@server/db/schema/game-history"
import { publishedGames } from "@server/db/schema/published-games"
import type { HostedDatabase } from "@server/publisher/hosted"
import { copyRows, selectList } from "@server/publisher/transfer"
import { ROBLOX_AGGREGATE_UNIVERSE_ID } from "@shared/games"
import { DAY_MS, HOUR_MS, utcDayStart, utcHourStart } from "@shared/time"

const LEVEL_WINDOW_MS = DAY_MS
const HOURLY_LEVEL = 50
const BUCKETED_LEVEL = 20
const LONG_HISTORY_LEVEL = 100
const WEEKLY_SNAPSHOT_LEVEL = 200

const SHORT_BUCKET_MS = 6 * HOUR_MS
const LONG_BUCKET_MS = DAY_MS

const HOURLY_WINDOW_MS = 48 * HOUR_MS
const SHORT_HISTORY_MS = 7 * DAY_MS
const LONG_HISTORY_MS = 30 * DAY_MS
const DAILY_SNAPSHOT_MS = 21 * DAY_MS
const WEEKLY_SNAPSHOT_MS = 180 * DAY_MS
const DESCRIPTION_HISTORY_MS = 90 * DAY_MS

const DAYS_PER_WEEK = 7
const WEEKLY_SNAPSHOT_DAY = 2

export interface HistoryScope {
  hosted: HostedDatabase
  pinnedIds: readonly number[]
  now: number
  retentionScale: number
}

export interface ChartedGames {
  publishedUntil: number
  hourlyIds: readonly number[]
  bucketedIds: readonly number[]
}

let thinnedShortUntil = 0
let thinnedLongUntil = 0

function hourlyWindowStart({ now, retentionScale }: HistoryScope): number {
  return (
    Math.floor((now - HOURLY_WINDOW_MS * retentionScale) / SHORT_BUCKET_MS) *
    SHORT_BUCKET_MS
  )
}

function isAmong(column: PgColumn, ids: readonly number[]): SQL {
  return sql`${column} in ${idSet(ids)}`
}

async function lastPublishedHour(hosted: HostedDatabase): Promise<number> {
  const rows = await hosted
    .select({ hourTs: max(ccuSamples.hourTs) })
    .from(ccuSamples)
    .where(eq(ccuSamples.universeId, ROBLOX_AGGREGATE_UNIVERSE_ID))
  return rows[0]?.hourTs ?? 0
}

export async function chartedGames({
  hosted,
  pinnedIds,
  now,
}: HistoryScope): Promise<ChartedGames> {
  const publishedUntil = await lastPublishedHour(hosted)
  const levelSince = Math.max(
    utcHourStart(Math.min(publishedUntil, now) - LEVEL_WINDOW_MS),
    utcHourStart(now - SHORT_HISTORY_MS)
  )
  const peakCcu = max(ccuSamples.peakCcu)
  const rows = await db
    .select({ universeId: ccuSamples.universeId, peakCcu })
    .from(ccuSamples)
    .innerJoin(
      publishedGames,
      eq(publishedGames.universeId, ccuSamples.universeId)
    )
    .where(gte(ccuSamples.hourTs, levelSince))
    .groupBy(ccuSamples.universeId)
    .having(gte(peakCcu, BUCKETED_LEVEL))
  const idsAbove = (minimumLevel: number): number[] => [
    ...new Set([
      ...pinnedIds,
      ...rows
        .filter((row) => (row.peakCcu ?? 0) >= minimumLevel)
        .map((row) => row.universeId),
    ]),
  ]
  return {
    publishedUntil,
    hourlyIds: idsAbove(HOURLY_LEVEL),
    bucketedIds: idsAbove(BUCKETED_LEVEL),
  }
}

async function pushHour(
  scope: HistoryScope,
  { hourlyIds }: ChartedGames,
  hourTs: number
): Promise<number> {
  const isAggregate = eq(ccuSamples.universeId, ROBLOX_AGGREGATE_UNIVERSE_ID)
  const wanted =
    hourTs < hourlyWindowStart(scope)
      ? isAggregate
      : or(isAggregate, isAmong(ccuSamples.universeId, hourlyIds))
  return copyRows(
    scope.hosted,
    ccuSamples,
    sql`select ${selectList(ccuSamples)} from ${ccuSamples}
      where ${and(eq(ccuSamples.hourTs, hourTs), wanted)}`
  )
}

async function pushBucketPeaks(
  scope: HistoryScope,
  { hourlyIds, bucketedIds }: ChartedGames,
  bucketEnd: number
): Promise<number> {
  const pushedHourly =
    bucketEnd <= hourlyWindowStart(scope)
      ? undefined
      : isAmong(ccuSamples.universeId, hourlyIds)
  return copyRows(
    scope.hosted,
    ccuSamples,
    sql`select distinct on (${ccuSamples.universeId}) ${selectList(ccuSamples)}
      from ${ccuSamples}
      where ${and(
        gte(ccuSamples.hourTs, bucketEnd - SHORT_BUCKET_MS),
        lt(ccuSamples.hourTs, bucketEnd),
        isAmong(ccuSamples.universeId, bucketedIds),
        pushedHourly === undefined ? undefined : not(pushedHourly)
      )}
      order by ${ccuSamples.universeId}, ${ccuSamples.peakCcu} desc,
        ${ccuSamples.hourTs}`
  )
}

export async function pushSamples(
  scope: HistoryScope,
  charted: ChartedGames
): Promise<number> {
  const currentHour = utcHourStart(scope.now)
  const firstHour = Math.max(
    charted.publishedUntil,
    utcHourStart(scope.now - SHORT_HISTORY_MS)
  )
  let pushed = 0
  for (let hourTs = firstHour; hourTs <= currentHour; hourTs += HOUR_MS) {
    if (hourTs > firstHour && hourTs % SHORT_BUCKET_MS === 0) {
      pushed += await pushBucketPeaks(scope, charted, hourTs)
    }
    pushed += await pushHour(scope, charted, hourTs)
  }
  return pushed
}

async function keepBucketPeaks(
  hosted: HostedDatabase,
  from: number,
  until: number,
  bucketMs: number
): Promise<number> {
  const bucketWidth = sql.raw(String(bucketMs))
  return runWrite(
    hosted.execute(
      sql`delete from ${ccuSamples}
        using (
          select ${ccuSamples.universeId} as ranked_universe_id,
            ${ccuSamples.hourTs} as ranked_hour_ts,
            row_number() over (
              partition by ${ccuSamples.universeId},
                ${ccuSamples.hourTs} / ${bucketWidth}
              order by ${ccuSamples.peakCcu} desc, ${ccuSamples.hourTs}
            ) as peak_rank
          from ${ccuSamples}
          where ${and(
            gte(ccuSamples.hourTs, from),
            lt(ccuSamples.hourTs, until),
            ne(ccuSamples.universeId, ROBLOX_AGGREGATE_UNIVERSE_ID)
          )}
        ) ranked
        where peak_rank > 1
          and ${ccuSamples.universeId} = ranked_universe_id
          and ${ccuSamples.hourTs} = ranked_hour_ts`
    )
  )
}

export async function thinSamples(scope: HistoryScope): Promise<number> {
  const { hosted, pinnedIds, now, retentionScale } = scope
  const shortUntil = hourlyWindowStart(scope)
  if (shortUntil <= thinnedShortUntil) return 0

  const shortHistoryStart = now - SHORT_HISTORY_MS * retentionScale
  const longUntil =
    Math.floor(shortHistoryStart / LONG_BUCKET_MS) * LONG_BUCKET_MS
  let removed = await runWrite(
    hosted
      .delete(ccuSamples)
      .where(
        and(
          ne(ccuSamples.universeId, ROBLOX_AGGREGATE_UNIVERSE_ID),
          lt(ccuSamples.hourTs, now - LONG_HISTORY_MS * retentionScale)
        )
      )
  )
  removed += await runWrite(
    hosted.execute(
      sql`delete from ${ccuSamples}
        where ${and(
          not(
            isAmong(ccuSamples.universeId, [
              ROBLOX_AGGREGATE_UNIVERSE_ID,
              ...pinnedIds,
            ])
          ),
          lt(ccuSamples.hourTs, shortHistoryStart)
        )}
          and ${ccuSamples.universeId} in (
            select ${ccuSamples.universeId} from ${ccuSamples}
            group by ${ccuSamples.universeId}
            having max(${ccuSamples.peakCcu}) < ${LONG_HISTORY_LEVEL})`
    )
  )
  removed += await keepBucketPeaks(
    hosted,
    thinnedShortUntil,
    shortUntil,
    SHORT_BUCKET_MS
  )
  if (longUntil > thinnedLongUntil) {
    removed += await keepBucketPeaks(
      hosted,
      thinnedLongUntil,
      longUntil,
      LONG_BUCKET_MS
    )
  }
  thinnedShortUntil = shortUntil
  thinnedLongUntil = Math.max(thinnedLongUntil, longUntil)
  return removed
}

export async function pushDailySnapshots(
  { hosted, now, retentionScale }: HistoryScope,
  { hourlyIds }: ChartedGames
): Promise<number> {
  const watermarks = await hosted
    .select({ dayTs: max(gameDailySnapshots.dayTs) })
    .from(gameDailySnapshots)
  const days = await db
    .selectDistinct({ dayTs: gameDailySnapshots.dayTs })
    .from(gameDailySnapshots)
    .where(
      and(
        gte(gameDailySnapshots.dayTs, watermarks[0]?.dayTs ?? 0),
        gte(
          gameDailySnapshots.dayTs,
          utcDayStart(now - DAILY_SNAPSHOT_MS * retentionScale)
        )
      )
    )
    .orderBy(asc(gameDailySnapshots.dayTs))
  let pushed = 0
  for (const { dayTs } of days) {
    pushed += await copyRows(
      hosted,
      gameDailySnapshots,
      sql`select ${selectList(gameDailySnapshots, {
        icon_url: sql`null::text`,
        thumbnail_url: sql`null::text`,
      })}
        from ${gameDailySnapshots}
        where ${and(
          eq(gameDailySnapshots.dayTs, dayTs),
          isAmong(gameDailySnapshots.universeId, hourlyIds)
        )}`
    )
  }
  return pushed
}

export async function thinDailySnapshots({
  hosted,
  pinnedIds,
  now,
  retentionScale,
}: HistoryScope): Promise<number> {
  const dayNumber = sql`${gameDailySnapshots.dayTs} / ${sql.raw(String(DAY_MS))}`
  const isWeeklyMark = sql`${gameDailySnapshots.playing} >= ${WEEKLY_SNAPSHOT_LEVEL}
    and ${dayNumber} % ${sql.raw(String(DAYS_PER_WEEK))} =
      ${sql.raw(String(WEEKLY_SNAPSHOT_DAY))}`
  const isKept = and(
    gte(
      gameDailySnapshots.dayTs,
      utcDayStart(now - WEEKLY_SNAPSHOT_MS * retentionScale)
    ),
    or(isWeeklyMark, isAmong(gameDailySnapshots.universeId, pinnedIds))
  )
  return runWrite(
    hosted.execute(
      sql`delete from ${gameDailySnapshots}
        where ${lt(
          gameDailySnapshots.dayTs,
          utcDayStart(now - DAILY_SNAPSHOT_MS * retentionScale)
        )}
          and not (${isKept})`
    )
  )
}

export async function pushDescriptionChanges(
  scope: HistoryScope,
  { hourlyIds }: ChartedGames
): Promise<number> {
  const watermarks = await scope.hosted
    .select({ observedAt: max(gameDescriptionSnapshots.observedAt) })
    .from(gameDescriptionSnapshots)
  return copyRows(
    scope.hosted,
    gameDescriptionSnapshots,
    sql`select ${selectList(gameDescriptionSnapshots)}
      from ${gameDescriptionSnapshots}
      where ${and(
        gt(
          gameDescriptionSnapshots.observedAt,
          watermarks[0]?.observedAt ?? scope.now - DAY_MS
        ),
        isAmong(gameDescriptionSnapshots.universeId, hourlyIds)
      )}`
  )
}

export async function thinDescriptionChanges({
  hosted,
  now,
  retentionScale,
}: HistoryScope): Promise<number> {
  const newer = alias(gameDescriptionSnapshots, "newer")
  return runWrite(
    hosted.delete(gameDescriptionSnapshots).where(
      and(
        lt(
          gameDescriptionSnapshots.observedAt,
          now - DESCRIPTION_HISTORY_MS * retentionScale
        ),
        exists(
          hosted
            .select({ observedAt: newer.observedAt })
            .from(newer)
            .where(
              and(
                eq(newer.universeId, gameDescriptionSnapshots.universeId),
                gt(newer.observedAt, gameDescriptionSnapshots.observedAt)
              )
            )
        )
      )
    )
  )
}
