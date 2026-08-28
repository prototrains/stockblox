import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core"

import { epochMs, largeCount, robloxId } from "@server/db/schema/columns"

export const badges = pgTable(
  "badges",
  {
    badgeId: robloxId().primaryKey(),
    universeId: robloxId().notNull(),
    name: text().notNull(),
    description: text(),
    enabled: boolean().notNull().default(true),
    badgeCreatedAt: epochMs(),
    firstSeenAt: epochMs().notNull(),
    lastSeenAt: epochMs().notNull(),
  },
  (table) => [index("badges_universe_idx").on(table.universeId)]
)

export const badgeStatSamples = pgTable(
  "badge_stat_samples",
  {
    badgeId: robloxId().notNull(),
    universeId: robloxId().notNull(),
    dayTs: epochMs().notNull(),
    awardedCount: largeCount().notNull(),
    pastDayAwardedCount: integer().notNull(),
    winRatePercentage: doublePrecision().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.badgeId, table.dayTs] }),
    index("badge_stat_samples_universe_day_idx").on(
      table.universeId,
      table.dayTs
    ),
    index("badge_stat_samples_day_idx").on(table.dayTs),
  ]
)
