import type { Static } from "@sinclair/typebox"
import { t } from "elysia"

import {
  filterSnapshotSchema,
  literalUnion,
  paginationQuery,
} from "@server/api/validation"
import { CCU_RANGES } from "@shared/games"
import { BEST_BUY_TIERS } from "@shared/scores"
import { DAY_KEY_PATTERN } from "@shared/time"

export const gamesListQuery = t.Object({
  ...filterSnapshotSchema.properties,
  ...paginationQuery.properties,
})

export type GamesListQuery = Static<typeof gamesListQuery>

export const bestBuysQuery = t.Object({
  tier: literalUnion(BEST_BUY_TIERS),
  ...paginationQuery.properties,
})

export type BestBuysQuery = Static<typeof bestBuysQuery>

export const ccuQuery = t.Object({
  range: t.Optional(literalUnion(CCU_RANGES)),
})

export const historyDayQuery = t.Object({
  at: t.String({
    pattern: DAY_KEY_PATTERN,
    error: "The snapshot date must be formatted as YYYY-MM-DD.",
  }),
})
