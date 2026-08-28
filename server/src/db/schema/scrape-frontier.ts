import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core"

import { epochMs } from "@server/db/schema/columns"

export const FRONTIER_KINDS = [
  "keyword-search",
  "autocomplete",
  "chart",
  "group-search",
  "group-games",
] as const

export type FrontierKind = (typeof FRONTIER_KINDS)[number]

export const scrapeFrontier = pgTable(
  "scrape_frontier",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    kind: text().$type<FrontierKind>().notNull(),
    token: text().notNull(),
    depth: integer().notNull().default(0),
    enqueuedAt: epochMs().notNull(),
  },
  (table) => [
    uniqueIndex("frontier_kind_token_idx").on(table.kind, table.token),
    index("frontier_dispatch_idx").on(table.kind, table.depth, table.id),
  ]
)
