import { index, integer, pgTable, text } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"

export type RefreshTier = "hot" | "normal" | "cold"

export const discoveredIds = pgTable(
  "discovered_ids",
  {
    universeId: robloxId().primaryKey(),
    firstSeenAt: epochMs().notNull(),
    lastRefreshedAt: epochMs(),
    infoDueAt: epochMs().notNull().default(0),
    votesDueAt: epochMs(),
    iconDueAt: epochMs(),
    bannerDueAt: epochMs(),
    monetizationDueAt: epochMs(),
    refreshTier: text().$type<RefreshTier>(),
    missingStreak: integer().notNull().default(0),
    missingSince: epochMs(),
  },
  (table) => [
    index("discovered_info_due_idx").on(table.infoDueAt),
    index("discovered_votes_due_idx").on(table.votesDueAt),
    index("discovered_icon_due_idx").on(table.iconDueAt),
    index("discovered_banner_due_idx").on(table.bannerDueAt),
    index("discovered_monetization_due_idx").on(table.monetizationDueAt),
    index("discovered_refresh_tier_idx").on(table.refreshTier),
  ]
)
