import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import type { AcquisitionStatus } from "@shared/deals"

export const gameAnnotations = pgTable(
  "game_annotations",
  {
    userId: text().notNull(),
    universeId: robloxId().notNull(),
    watchedAt: epochMs(),
    ignoredAt: epochMs(),
    note: text(),
    status: text().$type<AcquisitionStatus>(),
    updatedAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.universeId] }),
    index("game_annotations_watched_idx").on(table.userId, table.watchedAt),
    index("game_annotations_ignored_idx").on(table.userId, table.ignoredAt),
    index("game_annotations_status_idx").on(table.userId, table.status),
    index("game_annotations_universe_idx").on(table.universeId),
  ]
)
