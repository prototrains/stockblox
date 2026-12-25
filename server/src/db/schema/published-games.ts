import { integer, pgTable } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"

export const publishedGames = pgTable("published_games", {
  universeId: robloxId().primaryKey(),
  playing: integer().notNull(),
  pushedAt: epochMs().notNull(),
  scorePushedAt: epochMs().notNull().default(0),
})
