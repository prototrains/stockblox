import { index, integer, pgTable, primaryKey } from "drizzle-orm/pg-core"

import { epochMs, largeCount, robloxId } from "@server/db/schema/columns"

export const ccuSamples = pgTable(
  "ccu_samples",
  {
    universeId: robloxId().notNull(),
    hourTs: epochMs().notNull(),
    peakCcu: integer().notNull(),
    visits: largeCount(),
  },
  (table) => [
    primaryKey({ columns: [table.universeId, table.hourTs] }),
    index("ccu_samples_hour_ts_idx").on(table.hourTs),
  ]
)
