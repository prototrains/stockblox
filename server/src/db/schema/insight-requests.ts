import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import type { InsightKind } from "@shared/insights"

export const insightRequests = pgTable(
  "insight_requests",
  {
    userId: text().notNull(),
    universeId: robloxId().notNull(),
    kind: text().$type<InsightKind>().notNull(),
    requestedAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.universeId, table.kind] }),
    index("insight_requests_universe_idx").on(table.universeId),
  ]
)
