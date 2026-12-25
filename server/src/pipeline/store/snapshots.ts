import { and, eq, exists, gt, lt, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import { runWrite } from "@server/core/pg"
import { db } from "@server/db"
import {
  gameDailySnapshots,
  gameDescriptionSnapshots,
  gameImageArchives,
  gameUpdateEvents,
} from "@server/db/schema/game-history"
import { SAMPLED_INFO_MAX_AGE_MS } from "@server/pipeline/refresh-policy"
import { DAY_MS } from "@shared/time"

const DAILY_RETENTION_MS = 365 * DAY_MS
const UPDATE_EVENT_RETENTION_MS = 365 * DAY_MS
const DESCRIPTION_SNAPSHOT_RETENTION_MS = 365 * DAY_MS
const IMAGE_ARCHIVE_RETENTION_MS = 365 * DAY_MS

export async function snapshotAllGamesDaily(dayTs: number): Promise<number> {
  return runWrite(
    db.execute(sql`insert into game_daily_snapshots (
      universe_id, day_ts, name, icon_url, thumbnail_url, genre, primary_genre,
      subgenre, vip_servers_allowed, playing, visits, favorited_count,
      max_players, price, up_votes, down_votes, game_pass_count,
      developer_product_count, creator_id, creator_name, creator_type,
      creator_verified, updated_at)
      select universe_id, ${dayTs}, name, icon_url, thumbnail_url, genre,
        primary_genre, subgenre, vip_servers_allowed, playing, visits,
        favorited_count, max_players, price, up_votes, down_votes,
        game_pass_count, developer_product_count, creator_id, creator_name,
        creator_type, creator_verified, updated_at
      from games
      where info_fetched_at >= ${Date.now() - SAMPLED_INFO_MAX_AGE_MS}
      on conflict do nothing`)
  )
}

export async function pruneDailySnapshots(): Promise<number> {
  const cutoff = Date.now() - DAILY_RETENTION_MS
  return runWrite(
    db.delete(gameDailySnapshots).where(lt(gameDailySnapshots.dayTs, cutoff))
  )
}

export async function pruneUpdateEvents(): Promise<number> {
  const cutoff = Date.now() - UPDATE_EVENT_RETENTION_MS
  return runWrite(
    db.delete(gameUpdateEvents).where(lt(gameUpdateEvents.observedAt, cutoff))
  )
}

export async function pruneImageArchives(): Promise<number> {
  const cutoff = Date.now() - IMAGE_ARCHIVE_RETENTION_MS
  const newer = alias(gameImageArchives, "newer")
  return runWrite(
    db.delete(gameImageArchives).where(
      and(
        lt(gameImageArchives.observedAt, cutoff),
        exists(
          db
            .select({ observedAt: newer.observedAt })
            .from(newer)
            .where(
              and(
                eq(newer.universeId, gameImageArchives.universeId),
                eq(newer.kind, gameImageArchives.kind),
                gt(newer.observedAt, gameImageArchives.observedAt)
              )
            )
        )
      )
    )
  )
}

export async function pruneDescriptionSnapshots(): Promise<number> {
  const cutoff = Date.now() - DESCRIPTION_SNAPSHOT_RETENTION_MS
  const newer = alias(gameDescriptionSnapshots, "newer")
  return runWrite(
    db.delete(gameDescriptionSnapshots).where(
      and(
        lt(gameDescriptionSnapshots.observedAt, cutoff),
        exists(
          db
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
