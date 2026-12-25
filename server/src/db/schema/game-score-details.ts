import { jsonb, pgTable } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import { games } from "@server/db/schema/games"
import type { ScoreResult } from "@server/scores/engine"

export const gameScoreDetails = pgTable("game_score_details", {
  universeId: robloxId()
    .primaryKey()
    .references(() => games.universeId, { onDelete: "cascade" }),
  computedAt: epochMs().notNull(),
  result: jsonb().$type<ScoreResult>().notNull(),
})
