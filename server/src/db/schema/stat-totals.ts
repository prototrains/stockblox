import { sql } from "drizzle-orm"
import { check, integer, pgTable } from "drizzle-orm/pg-core"

import { largeCount } from "@server/db/schema/columns"

export const STAT_TOTALS_ID = 1

export const statTotals = pgTable(
  "stat_totals",
  {
    id: integer().primaryKey().default(STAT_TOTALS_ID),
    indexed: integer().notNull(),
    totalPlaying: integer().notNull(),
    ccuSamples: largeCount().notNull(),
  },
  (table) => [
    check(
      "stat_totals_singleton",
      sql`${table.id} = ${sql.raw(String(STAT_TOTALS_ID))}`
    ),
  ]
)
