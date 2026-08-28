import { and, asc, desc, eq, lte } from "drizzle-orm"

import { assertGameExists } from "@server/api/games/service"
import { badRequest } from "@server/core/errors"
import { publicObjectUrl } from "@server/core/object-store"
import { db } from "@server/db"
import {
  gameDailySnapshots,
  gameDescriptionSnapshots,
  gameImageArchives,
} from "@server/db/schema/game-history"
import type { GameImageKind } from "@shared/games"
import { DAY_MS, epochMsFromDayKey } from "@shared/time"

type HistoricalGame = typeof gameDailySnapshots.$inferSelect & {
  description: string | null
  archivedIconUrl: string | null
  archivedThumbnailUrl: string | null
}

type HistoricalSnapshot =
  | { status: "none" }
  | { status: "ready"; game: HistoricalGame }

async function descriptionOnDay(
  universeId: number,
  dayStartMs: number
): Promise<string | null> {
  const observed = await db
    .select({ description: gameDescriptionSnapshots.description })
    .from(gameDescriptionSnapshots)
    .where(
      and(
        eq(gameDescriptionSnapshots.universeId, universeId),
        lte(gameDescriptionSnapshots.observedAt, dayStartMs + DAY_MS)
      )
    )
    .orderBy(desc(gameDescriptionSnapshots.observedAt))
    .limit(1)
  return observed[0]?.description ?? null
}

async function archivedImageOnDay(
  universeId: number,
  kind: GameImageKind,
  dayStartMs: number
): Promise<string | null> {
  const archived = await db
    .select({ objectKey: gameImageArchives.objectKey })
    .from(gameImageArchives)
    .where(
      and(
        eq(gameImageArchives.universeId, universeId),
        eq(gameImageArchives.kind, kind),
        lte(gameImageArchives.observedAt, dayStartMs + DAY_MS)
      )
    )
    .orderBy(desc(gameImageArchives.observedAt))
    .limit(1)
  const objectKey = archived[0]?.objectKey
  return objectKey === undefined ? null : publicObjectUrl(objectKey)
}

export async function getHistoricalSnapshot(
  universeId: number,
  dayKey: string
): Promise<HistoricalSnapshot> {
  const dayStartMs = epochMsFromDayKey(dayKey)
  if (dayStartMs === null) {
    throw badRequest(`Date "${dayKey}" is not a real calendar date.`)
  }
  const snapshots = await db
    .select()
    .from(gameDailySnapshots)
    .where(
      and(
        eq(gameDailySnapshots.universeId, universeId),
        lte(gameDailySnapshots.dayTs, dayStartMs)
      )
    )
    .orderBy(desc(gameDailySnapshots.dayTs))
    .limit(1)
  const snapshot = snapshots[0]
  if (snapshot === undefined) {
    await assertGameExists(universeId)
    return { status: "none" }
  }
  const [description, archivedIconUrl, archivedThumbnailUrl] =
    await Promise.all([
      descriptionOnDay(universeId, dayStartMs),
      archivedImageOnDay(universeId, "icon", dayStartMs),
      archivedImageOnDay(universeId, "banner", dayStartMs),
    ])
  return {
    status: "ready",
    game: {
      ...snapshot,
      description,
      archivedIconUrl,
      archivedThumbnailUrl,
    },
  }
}

export async function listSnapshotDays(universeId: number): Promise<number[]> {
  await assertGameExists(universeId)
  const rows = await db
    .select({ dayTs: gameDailySnapshots.dayTs })
    .from(gameDailySnapshots)
    .where(eq(gameDailySnapshots.universeId, universeId))
    .orderBy(asc(gameDailySnapshots.dayTs))
  return rows.map((entry) => entry.dayTs)
}
