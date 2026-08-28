import { index, integer, pgTable, text } from "drizzle-orm/pg-core"

import { epochMs } from "@server/db/schema/columns"

export const keywords = pgTable(
  "keywords",
  {
    term: text().primaryKey(),
    addedAt: epochMs().notNull(),
    lastUsedAt: epochMs(),
    timesUsed: integer().notNull().default(0),
    totalResults: integer().notNull().default(0),
    newResults: integer().notNull().default(0),
  },
  (table) => [
    index("keywords_last_used_idx").on(table.lastUsedAt),
    index("keywords_times_used_idx").on(table.timesUsed),
  ]
)
