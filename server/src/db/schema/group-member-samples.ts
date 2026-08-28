import { index, integer, pgTable, primaryKey } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"

export const groupMemberSamples = pgTable(
  "group_member_samples",
  {
    groupId: robloxId().notNull(),
    dayTs: epochMs().notNull(),
    memberCount: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.dayTs] }),
    index("group_member_samples_day_idx").on(table.dayTs),
  ]
)
