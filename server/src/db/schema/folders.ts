import {
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"

export const folders = pgTable(
  "folders",
  {
    userId: text().notNull(),
    id: integer().notNull(),
    name: text().notNull(),
    color: text().notNull().default("#64748b"),
    createdAt: epochMs().notNull(),
    updatedAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("folders_user_idx").on(table.userId, table.name),
  ]
)

export const folderItems = pgTable(
  "folder_items",
  {
    userId: text().notNull(),
    folderId: integer().notNull(),
    universeId: robloxId().notNull(),
    addedAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.folderId, table.universeId] }),
    foreignKey({
      columns: [table.userId, table.folderId],
      foreignColumns: [folders.userId, folders.id],
    }).onDelete("cascade"),
    index("folder_items_universe_idx").on(table.universeId),
  ]
)
