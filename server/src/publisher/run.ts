import { sql } from "drizzle-orm"

import { createLogger } from "@server/core/logger"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import {
  gameDailySnapshots,
  gameDescriptionSnapshots,
} from "@server/db/schema/game-history"
import { gameScoreDetails } from "@server/db/schema/game-score-details"
import { gameScores } from "@server/db/schema/game-scores"
import { displayableGame, games } from "@server/db/schema/games"
import { STAT_TOTALS_ID, statTotals } from "@server/db/schema/stat-totals"
import {
  chartedGames,
  type HistoryScope,
  pushDailySnapshots,
  pushDescriptionChanges,
  pushSamples,
  thinDailySnapshots,
  thinDescriptionChanges,
  thinSamples,
} from "@server/publisher/history"
import {
  type HostedDatabase,
  withHostedDatabase,
} from "@server/publisher/hosted"
import {
  assertCollectorIsComplete,
  pinnedGameIds,
  pushGames,
  pushScores,
  reconcilePublishedGames,
  removeUnwantedGames,
} from "@server/publisher/published-games"
import { DAY_MS } from "@shared/time"

const log = createLogger("publisher")

const HOSTED_SIZE_SOFT_LIMIT_BYTES = 850_000_000
const HOSTED_SIZE_HARD_LIMIT_BYTES = 950_000_000
const FULL_RETENTION = 1
const REDUCED_RETENTION = 0.5

const HISTORY_TABLES = [ccuSamples, gameDailySnapshots] as const

const VACUUMED_TABLES = [
  games,
  gameScores,
  gameScoreDetails,
  gameDescriptionSnapshots,
  ...HISTORY_TABLES,
] as const

let compactedAt = 0
let analyzedAt = 0

async function hostedSchemaReady(hosted: HostedDatabase): Promise<boolean> {
  const rows = await hosted.execute<{ ready: boolean }>(
    sql`select to_regclass('public.game_score_details') is not null as ready`
  )
  return rows[0]?.ready === true
}

async function hostedSizeBytes(hosted: HostedDatabase): Promise<number> {
  const rows = await hosted.execute<{ size: string }>(
    sql`select pg_database_size(current_database())::text as size`
  )
  return Number(rows[0]?.size ?? 0)
}

async function sizeAfterCompaction(
  hosted: HostedDatabase,
  now: number
): Promise<number> {
  const sizeBytes = await hostedSizeBytes(hosted)
  if (sizeBytes <= HOSTED_SIZE_SOFT_LIMIT_BYTES) return sizeBytes
  if (now - compactedAt < DAY_MS) return sizeBytes
  compactedAt = now
  try {
    for (const table of HISTORY_TABLES) {
      await hosted.execute(sql`vacuum full ${table}`)
    }
  } catch (error) {
    log.warn("The hosted database could not be compacted", { error, sizeBytes })
    return sizeBytes
  }
  const compactedBytes = await hostedSizeBytes(hosted)
  log.warn("The hosted database was near its limit and was compacted", {
    sizeBytes,
    compactedBytes,
  })
  return compactedBytes
}

async function tidyTables(hosted: HostedDatabase, now: number): Promise<void> {
  const isAnalyzeDue = now - analyzedAt >= DAY_MS
  for (const table of VACUUMED_TABLES) {
    await hosted.execute(
      isAnalyzeDue ? sql`vacuum (analyze) ${table}` : sql`vacuum ${table}`
    )
  }
  if (isAnalyzeDue) analyzedAt = now
}

async function refreshHostedTotals(hosted: HostedDatabase): Promise<void> {
  await hosted.execute(
    sql`insert into ${statTotals} (id, indexed, total_playing, ccu_samples)
      select ${STAT_TOTALS_ID}::int, count(*)::int,
        coalesce(sum(${games.playing}), 0)::int, 0
      from ${games}
      where ${displayableGame}
      on conflict (id) do update
      set indexed = excluded.indexed, total_playing = excluded.total_playing`
  )
}

async function pushHistory(scope: HistoryScope) {
  const charted = await chartedGames(scope)
  return {
    pushedSamples: await pushSamples(scope, charted),
    pushedSnapshots: await pushDailySnapshots(scope, charted),
    pushedDescriptions: await pushDescriptionChanges(scope, charted),
  }
}

async function thinHistory(scope: HistoryScope) {
  return {
    removedSamples: await thinSamples(scope),
    removedSnapshots: await thinDailySnapshots(scope),
    removedDescriptions: await thinDescriptionChanges(scope),
  }
}

async function publish(hosted: HostedDatabase, now: number): Promise<void> {
  if (!(await hostedSchemaReady(hosted))) {
    log.warn("The hosted database is waiting for its migrations; skipping")
    return
  }
  const pinnedIds = await pinnedGameIds(hosted)
  const reconciled = await reconcilePublishedGames(hosted)
  await assertCollectorIsComplete(pinnedIds)
  const removedGames = await removeUnwantedGames(hosted, pinnedIds, now)
  if (removedGames > 0) await hosted.execute(sql`vacuum ${games}`)

  const sizeBytes = await sizeAfterCompaction(hosted, now)
  const isFull = sizeBytes > HOSTED_SIZE_HARD_LIMIT_BYTES
  const scope: HistoryScope = {
    hosted,
    pinnedIds,
    now,
    retentionScale:
      sizeBytes > HOSTED_SIZE_SOFT_LIMIT_BYTES
        ? REDUCED_RETENTION
        : FULL_RETENTION,
  }
  if (isFull) {
    log.error("The hosted database is almost full; not sending history", {
      sizeBytes,
    })
  }

  const pushedGames = await pushGames(hosted, pinnedIds, now)
  const pushedScores = await pushScores(hosted, now)
  const pushedHistory = isFull ? {} : await pushHistory(scope)
  const thinnedHistory = await thinHistory(scope)
  await refreshHostedTotals(hosted)
  await tidyTables(hosted, now)

  log.info("Published to the hosted database", {
    reconciled,
    removedGames,
    pushedGames,
    pushedScores,
    ...pushedHistory,
    ...thinnedHistory,
    sizeBytes: await hostedSizeBytes(hosted),
    durationMs: Date.now() - now,
  })
}

export async function runPublish(
  hostedUrl: URL,
  signal: AbortSignal
): Promise<void> {
  await withHostedDatabase(hostedUrl, signal, (hosted) =>
    publish(hosted, Date.now())
  )
}
