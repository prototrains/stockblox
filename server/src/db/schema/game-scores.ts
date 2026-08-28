import {
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
} from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import { games } from "@server/db/schema/games"
import type { EstimateConfidence, ValuationTier } from "@shared/scores"

export const gameScores = pgTable(
  "game_scores",
  {
    universeId: robloxId()
      .primaryKey()
      .references(() => games.universeId, { onDelete: "cascade" }),
    acquisitionScore: doublePrecision(),
    growthScore: doublePrecision(),
    undervaluedScore: doublePrecision(),
    engagementScore: doublePrecision(),
    activityScore: doublePrecision(),
    monetizationScore: doublePrecision(),
    riskScore: doublePrecision(),
    estimatedMonthlyUsd: integer(),
    estimatedSessionMinutes: integer(),
    valuationTier: text().$type<ValuationTier>(),
    priceRangeLow: integer(),
    priceRangeHigh: integer(),
    estimatedDau: integer(),
    estimatedDauLow: integer(),
    estimatedDauHigh: integer(),
    dauConfidence: text().$type<EstimateConfidence>(),
    estimatedNewPlayersPerDay: integer(),
    retentionD1Pct: doublePrecision("retention_d1_pct"),
    retentionD7Pct: doublePrecision("retention_d7_pct"),
    retentionD30Pct: doublePrecision("retention_d30_pct"),
    retentionConfidence: text().$type<EstimateConfidence>(),
    computedAt: epochMs().notNull(),
    staleAt: epochMs(),
  },
  (table) => [
    index("game_scores_acquisition_idx").on(table.acquisitionScore),
    index("game_scores_growth_idx").on(table.growthScore),
    index("game_scores_undervalued_idx").on(table.undervaluedScore),
    index("game_scores_monthly_usd_idx").on(table.estimatedMonthlyUsd),
    index("game_scores_price_high_idx").on(table.priceRangeHigh),
    index("game_scores_stale_idx").on(table.staleAt),
  ]
)
