import { integer, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import type { InsightKind } from "@shared/insights"

export type InsightArtifactState =
  | { status: "generating" }
  | { status: "ok" }
  | { status: "error"; message: string }

export const insightArtifacts = pgTable(
  "insight_artifacts",
  {
    universeId: robloxId().notNull(),
    kind: text().$type<InsightKind>().notNull(),
    generatedAt: epochMs().notNull(),
    modelId: text().notNull(),
    promptVersion: integer().notNull(),
    state: jsonb().$type<InsightArtifactState>().notNull(),
    content: jsonb(),
  },
  (table) => [primaryKey({ columns: [table.universeId, table.kind] })]
)
