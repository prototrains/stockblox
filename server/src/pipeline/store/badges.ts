import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm"

import { runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { badgeStatSamples, badges } from "@server/db/schema/badges"
import { badgeSampleEligibleGame, games } from "@server/db/schema/games"
import { recordStat } from "@server/pipeline/stats"
import type { UniverseBadgeEntry } from "@server/roblox/schemas"
import { DAY_MS, epochMsFromIso } from "@shared/time"

const BADGE_SAMPLE_RETENTION_MS = 180 * DAY_MS

export async function nextBadgeSampleBatch(
  resampleCutoff: number,
  limit: number
): Promise<number[]> {
  const rows = await db
    .select({ universeId: games.universeId })
    .from(games)
    .where(
      and(
        badgeSampleEligibleGame,
        or(
          isNull(games.badgesSampledAt),
          lt(games.badgesSampledAt, resampleCutoff)
        )
      )
    )
    .orderBy(asc(games.badgesSampledAt))
    .limit(limit)
  return rows.map((row) => row.universeId)
}

export async function storeBadgeSamples(
  universeId: number,
  dayTs: number,
  now: number,
  entries: readonly UniverseBadgeEntry[]
): Promise<number> {
  const badgeRows: (typeof badges.$inferInsert)[] = []
  const sampleRows: (typeof badgeStatSamples.$inferInsert)[] = []

  for (const entry of entries) {
    if (entry.id <= 0) continue
    badgeRows.push({
      badgeId: entry.id,
      universeId,
      name: entry.name ?? "",
      description: entry.description ?? null,
      enabled: entry.enabled ?? true,
      badgeCreatedAt: epochMsFromIso(entry.created),
      firstSeenAt: now,
      lastSeenAt: now,
    })
    sampleRows.push({
      badgeId: entry.id,
      universeId,
      dayTs,
      awardedCount: entry.statistics?.awardedCount ?? 0,
      pastDayAwardedCount: entry.statistics?.pastDayAwardedCount ?? 0,
      winRatePercentage: entry.statistics?.winRatePercentage ?? 0,
    })
  }
  if (sampleRows.length === 0) return 0

  const inserted = await db.transaction(async (transaction) => {
    await transaction
      .insert(badges)
      .values(badgeRows)
      .onConflictDoUpdate({
        target: badges.badgeId,
        set: {
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          enabled: sql`excluded.enabled`,
          lastSeenAt: sql`excluded.last_seen_at`,
        },
      })
    return runWrite(
      transaction
        .insert(badgeStatSamples)
        .values(sampleRows)
        .onConflictDoNothing()
    )
  })
  recordStat.badgeSamplesAdded(inserted)
  return inserted
}

export async function markBadgesSampled(
  universeId: number,
  sampledAt: number
): Promise<void> {
  await db
    .update(games)
    .set({ badgesSampledAt: sampledAt })
    .where(eq(games.universeId, universeId))
}

export async function pruneBadgeSamples(): Promise<number> {
  const cutoff = Date.now() - BADGE_SAMPLE_RETENTION_MS
  const removed = await runWrite(
    db.delete(badgeStatSamples).where(lt(badgeStatSamples.dayTs, cutoff))
  )
  recordStat.badgeSamplesRemoved(removed)
  return removed
}
