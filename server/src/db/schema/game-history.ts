import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core"

import { epochMs, largeCount, robloxId } from "@server/db/schema/columns"
import type { CreatorType, GameImageKind } from "@shared/games"

export const gameDailySnapshots = pgTable(
  "game_daily_snapshots",
  {
    universeId: robloxId().notNull(),
    dayTs: epochMs().notNull(),
    name: text().notNull(),
    iconUrl: text(),
    thumbnailUrl: text(),
    genre: text().notNull(),
    primaryGenre: text(),
    subgenre: text(),
    vipServersAllowed: boolean(),
    playing: integer().notNull(),
    visits: largeCount().notNull(),
    favoritedCount: largeCount().notNull(),
    maxPlayers: integer().notNull(),
    price: integer(),
    upVotes: largeCount().notNull(),
    downVotes: largeCount().notNull(),
    gamePassCount: integer(),
    developerProductCount: integer(),
    creatorId: robloxId().notNull(),
    creatorName: text().notNull(),
    creatorType: text().$type<CreatorType>().notNull(),
    creatorVerified: boolean().notNull(),
    updatedAt: epochMs(),
  },
  (table) => [
    primaryKey({ columns: [table.universeId, table.dayTs] }),
    index("game_daily_snapshots_day_idx").on(table.dayTs),
  ]
)

export const gameDescriptionSnapshots = pgTable(
  "game_description_snapshots",
  {
    universeId: robloxId().notNull(),
    observedAt: epochMs().notNull(),
    description: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.universeId, table.observedAt] }),
    index("game_description_snapshots_observed_idx").on(table.observedAt),
  ]
)

export const gameImageArchives = pgTable(
  "game_image_archives",
  {
    universeId: robloxId().notNull(),
    kind: text().$type<GameImageKind>().notNull(),
    observedAt: epochMs().notNull(),
    sourceUrl: text().notNull(),
    objectKey: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.universeId, table.kind, table.observedAt] }),
    index("game_image_archives_observed_idx").on(table.observedAt),
  ]
)

export const gameUpdateEvents = pgTable(
  "game_update_events",
  {
    universeId: robloxId().notNull(),
    updatedAt: epochMs().notNull(),
    observedAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.universeId, table.updatedAt] }),
    index("game_update_events_observed_idx").on(table.observedAt),
  ]
)
