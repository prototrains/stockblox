import { and, asc, gte, inArray, lte, min, type SQL, sql } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import { bindChunks, caseByKey } from "@server/core/pg"
import { db } from "@server/db"
import {
  discoveredIds,
  type RefreshTier,
} from "@server/db/schema/discovered-ids"
import {
  missingRetryDueAt,
  PURGE_MIN_MISSING_AGE_MS,
  PURGE_MIN_MISSING_STREAK,
  type RefreshConcern,
} from "@server/pipeline/refresh-policy"

type DiscoveredIdsUpdate = PgUpdateSetSource<typeof discoveredIds>

const DUE_FIELDS = {
  info: "infoDueAt",
  votes: "votesDueAt",
  icon: "iconDueAt",
  banner: "bannerDueAt",
  monetization: "monetizationDueAt",
} as const satisfies Record<
  RefreshConcern,
  keyof typeof discoveredIds.$inferInsert
>

export interface RefreshCandidate {
  universeId: number
  tier: RefreshTier | null
}

interface InfoScheduleEntry {
  universeId: number
  tier: RefreshTier
  dueAt: number
}

interface ConcernScheduleEntry {
  universeId: number
  dueAt: number
}

function dueColumn(concern: RefreshConcern) {
  return discoveredIds[DUE_FIELDS[concern]]
}

function dueUpdate(
  concern: RefreshConcern,
  dueAt: SQL | number
): DiscoveredIdsUpdate {
  return { [DUE_FIELDS[concern]]: dueAt }
}

async function updateByChunks(
  universeIds: readonly number[],
  values: (idChunk: readonly number[]) => DiscoveredIdsUpdate
): Promise<void> {
  await db.transaction(async (transaction) => {
    for (const idChunk of bindChunks(universeIds)) {
      await transaction
        .update(discoveredIds)
        .set(values(idChunk))
        .where(inArray(discoveredIds.universeId, idChunk))
    }
  })
}

export async function nextDueBatch(
  concern: RefreshConcern,
  limit: number,
  now: number
): Promise<RefreshCandidate[]> {
  const column = dueColumn(concern)
  return db
    .select({
      universeId: discoveredIds.universeId,
      tier: discoveredIds.refreshTier,
    })
    .from(discoveredIds)
    .where(lte(column, now))
    .orderBy(asc(column))
    .limit(limit)
}

export async function soonestDueAt(
  concern: RefreshConcern
): Promise<number | null> {
  const rows = await db
    .select({ dueAt: min(dueColumn(concern)) })
    .from(discoveredIds)
  return rows[0]?.dueAt ?? null
}

export async function applyInfoSchedule(
  entries: readonly InfoScheduleEntry[],
  now: number
): Promise<void> {
  if (entries.length === 0) return
  const byUniverseId = new Map(
    entries.map((entry) => [entry.universeId, entry] as const)
  )
  await updateByChunks([...byUniverseId.keys()], (idChunk) => ({
    lastRefreshedAt: now,
    infoDueAt: caseByKey(
      discoveredIds.universeId,
      discoveredIds.infoDueAt,
      idChunk,
      (universeId) => byUniverseId.get(universeId)?.dueAt ?? now
    ),
    refreshTier: caseByKey(
      discoveredIds.universeId,
      discoveredIds.refreshTier,
      idChunk,
      (universeId) => byUniverseId.get(universeId)?.tier ?? "normal"
    ),
    votesDueAt: sql`coalesce(${discoveredIds.votesDueAt}, ${now})`,
    iconDueAt: sql`coalesce(${discoveredIds.iconDueAt}, ${now})`,
    bannerDueAt: sql`coalesce(${discoveredIds.bannerDueAt}, ${now})`,
    monetizationDueAt: sql`coalesce(${discoveredIds.monetizationDueAt}, ${now})`,
    missingStreak: 0,
    missingSince: null,
  }))
}

export async function applyConcernSchedule(
  concern: RefreshConcern,
  entries: readonly ConcernScheduleEntry[]
): Promise<void> {
  if (entries.length === 0) return
  const dueByUniverseId = new Map(
    entries.map((entry) => [entry.universeId, entry.dueAt] as const)
  )
  await updateByChunks([...dueByUniverseId.keys()], (idChunk) =>
    dueUpdate(
      concern,
      caseByKey(
        discoveredIds.universeId,
        dueColumn(concern),
        idChunk,
        (universeId) => dueByUniverseId.get(universeId) ?? 0
      )
    )
  )
}

export async function delayDueTimes(
  concern: RefreshConcern,
  universeIds: readonly number[],
  dueAt: number
): Promise<void> {
  if (universeIds.length === 0) return
  await updateByChunks(universeIds, () => dueUpdate(concern, dueAt))
}

export async function markUniversesMissing(
  universeIds: readonly number[],
  now: number
): Promise<void> {
  if (universeIds.length === 0) return
  await updateByChunks(universeIds, () => ({
    missingStreak: sql`${discoveredIds.missingStreak} + 1`,
    missingSince: sql`coalesce(${discoveredIds.missingSince}, ${now})`,
    infoDueAt: missingRetryDueAt(now),
  }))
}

export async function expiredMissingUniverses(
  universeIds: readonly number[],
  now: number
): Promise<number[]> {
  if (universeIds.length === 0) return []
  const expired: number[] = []
  for (const idChunk of bindChunks(universeIds)) {
    const rows = await db
      .select({ universeId: discoveredIds.universeId })
      .from(discoveredIds)
      .where(
        and(
          inArray(discoveredIds.universeId, idChunk),
          gte(discoveredIds.missingStreak, PURGE_MIN_MISSING_STREAK),
          lte(discoveredIds.missingSince, now - PURGE_MIN_MISSING_AGE_MS)
        )
      )
    for (const row of rows) expired.push(row.universeId)
  }
  return expired
}
