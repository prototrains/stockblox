import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core"

import { epochMs } from "@server/db/schema/columns"
import type { FilterSnapshot } from "@shared/filters"

export const filterPresets = pgTable(
  "filter_presets",
  {
    userId: text().notNull(),
    id: integer().notNull(),
    name: text().notNull(),
    filters: jsonb().$type<FilterSnapshot>().notNull(),
    createdAt: epochMs().notNull(),
    updatedAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("filter_presets_user_idx").on(table.userId, table.name),
  ]
)
