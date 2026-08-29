import { and, asc, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm"

import { db } from "@server/db"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { gameDailySnapshots } from "@server/db/schema/game-history"
import { DAY_MS } from "@shared/time"

const SERIES_WINDOW_DAYS = 365
const SERIES_WINDOW_MS = SERIES_WINDOW_DAYS * DAY_MS

export interface DailySeriesPoint {
  dayTs: number
  visits: number
  favoritedCount: number
  upVotes: number
  downVotes: number
}

export interface CcuCandle {
  dayTs: number
  open: number
  high: number
  low: number
  close: number
  source: "hourly" | "daily"
}

export interface HourlyVisitsPoint {
  hourTs: number
  visits: number
}

function dayBucketExpression() {
  const dayMs = sql.raw(String(DAY_MS))
  return sql<number>`(${ccuSamples.hourTs} / ${dayMs}) * ${dayMs}`
}

export async function getDailySeries(
  universeId: number
): Promise<DailySeriesPoint[]> {
  const rows = await db
    .select({
      dayTs: gameDailySnapshots.dayTs,
      visits: gameDailySnapshots.visits,
      favoritedCount: gameDailySnapshots.favoritedCount,
      upVotes: gameDailySnapshots.upVotes,
      downVotes: gameDailySnapshots.downVotes,
    })
    .from(gameDailySnapshots)
    .where(
      and(
        eq(gameDailySnapshots.universeId, universeId),
        gte(gameDailySnapshots.dayTs, Date.now() - SERIES_WINDOW_MS)
      )
    )
    .orderBy(desc(gameDailySnapshots.dayTs))
    .limit(SERIES_WINDOW_DAYS)
  return rows.toReversed()
}

export async function getHourlyVisits(
  universeId: number
): Promise<HourlyVisitsPoint[]> {
  const rows = await db
    .select({ hourTs: ccuSamples.hourTs, visits: ccuSamples.visits })
    .from(ccuSamples)
    .where(
      and(
        eq(ccuSamples.universeId, universeId),
        gte(ccuSamples.hourTs, Date.now() - SERIES_WINDOW_MS),
        isNotNull(ccuSamples.visits)
      )
    )
    .orderBy(asc(ccuSamples.hourTs))
  const points: HourlyVisitsPoint[] = []
  for (const row of rows) {
    if (row.visits === null) continue
    points.push({ hourTs: row.hourTs, visits: row.visits })
  }
  return points
}

export async function getCcuCandles(universeId: number): Promise<CcuCandle[]> {
  const windowStart = Date.now() - SERIES_WINDOW_MS
  const dayTs = dayBucketExpression()
  const hourlyRows = await db
    .select({
      dayTs,
      open: sql<number>`(array_agg(${ccuSamples.peakCcu} order by ${ccuSamples.hourTs} asc))[1]`,
      high: sql<number>`max(${ccuSamples.peakCcu})`,
      low: sql<number>`min(${ccuSamples.peakCcu})`,
      close: sql<number>`(array_agg(${ccuSamples.peakCcu} order by ${ccuSamples.hourTs} desc))[1]`,
    })
    .from(ccuSamples)
    .where(
      and(
        eq(ccuSamples.universeId, universeId),
        gte(ccuSamples.hourTs, windowStart)
      )
    )
    .groupBy(dayTs)
    .orderBy(asc(dayTs))
    .limit(SERIES_WINDOW_DAYS)

  const earliestHourlyDay = hourlyRows[0]?.dayTs ?? Date.now()
  const dailyRows = await db
    .select({
      dayTs: gameDailySnapshots.dayTs,
      playing: gameDailySnapshots.playing,
    })
    .from(gameDailySnapshots)
    .where(
      and(
        eq(gameDailySnapshots.universeId, universeId),
        gte(gameDailySnapshots.dayTs, windowStart),
        lt(gameDailySnapshots.dayTs, earliestHourlyDay)
      )
    )
    .orderBy(asc(gameDailySnapshots.dayTs))
    .limit(SERIES_WINDOW_DAYS)

  const candles: CcuCandle[] = dailyRows.map((row) => ({
    dayTs: row.dayTs,
    open: row.playing,
    high: row.playing,
    low: row.playing,
    close: row.playing,
    source: "daily",
  }))
  for (const row of hourlyRows) {
    candles.push({ ...row, source: "hourly" })
  }
  return candles
}
