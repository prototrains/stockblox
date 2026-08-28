import { eq } from "drizzle-orm"

import { db } from "@server/db"
import { STAT_TOTALS_ID, statTotals } from "@server/db/schema/stat-totals"

export interface DashboardStats {
  indexed: number
  totalPlaying: number
}

function bucketIndexedCount(count: number): number {
  if (count >= 100_000) return Math.floor(count / 100_000) * 100_000
  if (count >= 50_000) return 50_000
  if (count >= 10_000) return 10_000
  return count
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const rows = await db
    .select({
      indexed: statTotals.indexed,
      totalPlaying: statTotals.totalPlaying,
    })
    .from(statTotals)
    .where(eq(statTotals.id, STAT_TOTALS_ID))
  const totals = rows[0]
  return {
    indexed: bucketIndexedCount(totals?.indexed ?? 0),
    totalPlaying: totals?.totalPlaying ?? 0,
  }
}
