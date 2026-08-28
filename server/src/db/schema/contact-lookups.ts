import { index, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import type { CreatorType } from "@shared/games"

export interface ContactLookupSocial {
  type: string
  url: string
  source: "game-social-links" | "group-social-links" | "promotion-channels"
}

export interface ContactLookupPayload {
  creatorId: number
  creatorType: CreatorType
  creatorName: string
  displayName: string | null
  ownerUserId: number | null
  ownerUsername: string | null
  socials: ContactLookupSocial[]
  discordInvites: string[]
  devforumUrl: string | null
}

export const contactLookups = pgTable(
  "contact_lookups",
  {
    userId: text().notNull(),
    universeId: robloxId().notNull(),
    fetchedAt: epochMs().notNull(),
    payload: jsonb().$type<ContactLookupPayload>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.universeId] }),
    index("contact_lookups_universe_idx").on(table.universeId),
  ]
)
