import { and, desc, eq, gt, isNotNull, isNull, lt, max, or } from "drizzle-orm"

import { runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { games } from "@server/db/schema/games"
import { groupMemberSamples } from "@server/db/schema/group-member-samples"
import { DAY_MS } from "@shared/time"

const GROUP_SAMPLE_RETENTION_MS = 365 * DAY_MS

export async function nextGroupSampleBatch(
  dayTs: number,
  limit: number
): Promise<number[]> {
  const rows = await db
    .select({ groupId: games.creatorId })
    .from(games)
    .leftJoin(
      groupMemberSamples,
      and(
        eq(groupMemberSamples.groupId, games.creatorId),
        eq(groupMemberSamples.dayTs, dayTs)
      )
    )
    .where(
      and(
        eq(games.creatorType, "Group"),
        gt(games.creatorId, 0),
        isNotNull(games.infoFetchedAt),
        or(gt(games.playing, 0), gt(games.peakCcu, 0)),
        isNull(groupMemberSamples.groupId)
      )
    )
    .groupBy(games.creatorId)
    .orderBy(desc(max(games.playing)))
    .limit(limit)
  return rows.map((row) => row.groupId)
}

export async function storeGroupMemberSample(
  groupId: number,
  dayTs: number,
  memberCount: number
): Promise<void> {
  await db
    .insert(groupMemberSamples)
    .values({ groupId, dayTs, memberCount })
    .onConflictDoNothing()
}

export async function pruneGroupMemberSamples(): Promise<number> {
  const cutoff = Date.now() - GROUP_SAMPLE_RETENTION_MS
  return runWrite(
    db.delete(groupMemberSamples).where(lt(groupMemberSamples.dayTs, cutoff))
  )
}
