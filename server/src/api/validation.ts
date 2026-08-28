import type { TLiteral, TOptional, TSchema } from "@sinclair/typebox"
import { t } from "elysia"

import {
  FILTER_LIMITS,
  SORT_DIRECTIONS,
  SORT_OPTIONS,
  type FilterSnapshot,
} from "@shared/filters"
import { CREATOR_TYPES } from "@shared/games"
import { DAY_KEY_PATTERN } from "@shared/time"

const MAX_UNIVERSE_ID = Number.MAX_SAFE_INTEGER
const MAX_SURROGATE_ID = 2_147_483_647
const MAX_PAGE_SIZE = 60
const MAX_CURSOR_LENGTH = 256

export const DEFAULT_PAGE_SIZE = 24

const NON_BLANK_PATTERN = String.raw`\S`

export function literalUnion<const Values extends readonly string[]>(
  values: Values
) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const members = values.map((value) => t.Literal(value)) as [
    TLiteral<Values[number]>,
    ...TLiteral<Values[number]>[],
  ]
  return t.Union(members)
}

interface TrimmedStringOptions {
  maxLength: number
  minLength?: number
}

export function trimmedString(options: TrimmedStringOptions) {
  const minLength = options.minLength ?? 0
  const base = t.String({
    maxLength: options.maxLength,
    ...(minLength > 0 ? { minLength, pattern: NON_BLANK_PATTERN } : {}),
  })
  return t
    .Transform(base)
    .Decode((value) => value.trim())
    .Encode((value) => value)
}

export const universeIdSchema = t.Integer({
  minimum: 0,
  maximum: MAX_UNIVERSE_ID,
})

export const surrogateIdSchema = t.Integer({
  minimum: 1,
  maximum: MAX_SURROGATE_ID,
})

export const universeIdParam = t.Object({
  universeId: universeIdSchema,
})

export const paginationQuery = t.Object({
  cursor: t.Optional(t.String({ maxLength: MAX_CURSOR_LENGTH })),
  limit: t.Optional(t.Integer({ minimum: 1, maximum: MAX_PAGE_SIZE })),
})

function optionalCount() {
  return t.Optional(t.Numeric(FILTER_LIMITS.count))
}

function optionalRatio() {
  return t.Optional(t.Numeric(FILTER_LIMITS.ratio))
}

function optionalScore() {
  return t.Optional(t.Numeric(FILTER_LIMITS.score))
}

function optionalDayKey() {
  return t.Optional(t.String({ pattern: DAY_KEY_PATTERN }))
}

type FilterSnapshotProperties = {
  [Key in keyof Required<FilterSnapshot>]: TOptional<
    TSchema & { static: Required<FilterSnapshot>[Key] }
  >
}

export const filterSnapshotSchema = t.Object({
  search: t.Optional(t.String({ maxLength: FILTER_LIMITS.searchLength })),
  searchCreator: t.Optional(t.BooleanString()),
  searchDescription: t.Optional(t.BooleanString()),
  genre: t.Optional(t.String({ maxLength: FILTER_LIMITS.genreLength })),
  sort: t.Optional(literalUnion(SORT_OPTIONS)),
  sortDirection: t.Optional(literalUnion(SORT_DIRECTIONS)),
  creatorType: t.Optional(literalUnion(CREATOR_TYPES)),
  verifiedOnly: t.Optional(t.BooleanString()),
  minPlaying: optionalCount(),
  maxPlaying: optionalCount(),
  minVisits: optionalCount(),
  maxVisits: optionalCount(),
  minFavorites: optionalCount(),
  maxFavorites: optionalCount(),
  minUpVotes: optionalCount(),
  maxUpVotes: optionalCount(),
  minDownVotes: optionalCount(),
  maxDownVotes: optionalCount(),
  minLikeRatio: optionalRatio(),
  maxLikeRatio: optionalRatio(),
  minPeakCcu: optionalCount(),
  maxPeakCcu: optionalCount(),
  minCapacity: optionalCount(),
  maxCapacity: optionalCount(),
  createdAfter: optionalDayKey(),
  createdBefore: optionalDayKey(),
  updatedAfter: optionalDayKey(),
  updatedBefore: optionalDayKey(),
  minAcquisitionScore: optionalScore(),
  maxAcquisitionScore: optionalScore(),
  minGrowthScore: optionalScore(),
  maxGrowthScore: optionalScore(),
  minUndervaluedScore: optionalScore(),
  maxUndervaluedScore: optionalScore(),
} satisfies FilterSnapshotProperties)
