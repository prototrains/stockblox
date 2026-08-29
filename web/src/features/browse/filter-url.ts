import type {
  SearchMiddleware,
  SearchSchemaInput,
} from "@tanstack/react-router"

import {
  DEFAULT_SORT,
  DEFAULT_SORT_DIRECTION,
  FILTER_LIMITS,
  type FilterSnapshot,
  type SortDirection,
  type SortOption,
} from "@shared/filters"
import { epochMsFromDayKey } from "@shared/time"
import {
  ACTIVE_FILTER_KEYS,
  ALL_RANGES,
  DAY_FILTER_KEYS,
  isBrowseMode,
  isCreatorType,
  isSortOption,
  type BrowseMode,
} from "@web/features/browse/filter-fields"
import { lastUsedValue } from "@web/features/browse/last-used"

export interface GamesSearch extends FilterSnapshot {
  sort: SortOption
  sortDirection: SortDirection
  mode: BrowseMode
}

export type GamesSearchInput = {
  [Key in keyof GamesSearch]?: GamesSearch[Key] | undefined
}

interface NumericBounds {
  minimum: number
  maximum: number
}

const DEFAULT_SEARCH = {
  sort: DEFAULT_SORT,
  sortDirection: DEFAULT_SORT_DIRECTION,
  mode: "simple",
} satisfies Pick<GamesSearch, "sort" | "sortDirection" | "mode">

const LAST_SEARCH_STORAGE_KEY = "stockblox.games.last-search"

const GAMES_SEARCH_KEYS: readonly (keyof GamesSearch)[] = [
  "sort",
  "sortDirection",
  "mode",
  "search",
  "searchCreator",
  "searchDescription",
  ...ACTIVE_FILTER_KEYS,
]

function readText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (trimmed.length === 0) return undefined
  return trimmed.slice(0, maxLength)
}

function isFlagOn(value: unknown): boolean {
  return value === true || value === "true"
}

function readNumber(value: unknown, bounds: NumericBounds): number | undefined {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN
  if (!Number.isFinite(numeric)) return undefined
  if (numeric < bounds.minimum || numeric > bounds.maximum) return undefined
  return numeric
}

function readDayKey(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  return epochMsFromDayKey(value) === null ? undefined : value
}

function isSortDirection(value: unknown): value is SortDirection {
  return value === "desc" || value === "asc"
}

function parseGamesSearch(source: GamesSearchInput): GamesSearch {
  const parsed: GamesSearch = {
    sort: isSortOption(source.sort) ? source.sort : DEFAULT_SEARCH.sort,
    sortDirection: isSortDirection(source.sortDirection)
      ? source.sortDirection
      : DEFAULT_SEARCH.sortDirection,
    mode: isBrowseMode(source.mode) ? source.mode : DEFAULT_SEARCH.mode,
  }

  const searchText = readText(source.search, FILTER_LIMITS.searchLength)
  if (searchText !== undefined) parsed.search = searchText
  if (isFlagOn(source.searchCreator)) parsed.searchCreator = true
  if (isFlagOn(source.searchDescription)) parsed.searchDescription = true
  const genre = readText(source.genre, FILTER_LIMITS.genreLength)
  if (genre !== undefined) parsed.genre = genre
  if (isCreatorType(source.creatorType)) parsed.creatorType = source.creatorType
  if (isFlagOn(source.verifiedOnly)) parsed.verifiedOnly = true

  for (const spec of ALL_RANGES) {
    const bounds = FILTER_LIMITS[spec.kind]
    const low = readNumber(source[spec.minKey], bounds)
    if (low !== undefined) parsed[spec.minKey] = low
    const high = readNumber(source[spec.maxKey], bounds)
    if (high !== undefined) parsed[spec.maxKey] = high
  }

  for (const key of DAY_FILTER_KEYS) {
    const dayKey = readDayKey(source[key])
    if (dayKey !== undefined) parsed[key] = dayKey
  }

  return parsed
}

const lastUsedSearch = lastUsedValue<GamesSearch>(
  LAST_SEARCH_STORAGE_KEY,
  (stored) =>
    typeof stored === "object" && stored !== null && !Array.isArray(stored)
      ? parseGamesSearch(stored)
      : null
)

export function validateGamesSearch(
  raw: GamesSearchInput & SearchSchemaInput
): GamesSearch {
  return parseGamesSearch(raw)
}

export function patchGamesSearch(
  previous: GamesSearch,
  patch: GamesSearchInput
): GamesSearch {
  return parseGamesSearch({ ...previous, ...patch })
}

export function rangePatch<Key extends keyof GamesSearch>(
  lowKey: Key,
  highKey: Key,
  low: GamesSearch[Key],
  high: GamesSearch[Key]
): GamesSearchInput {
  const patch: GamesSearchInput = {}
  patch[lowKey] = low
  patch[highKey] = high
  return patch
}

export function activeFilterCount(search: GamesSearch): number {
  return ACTIVE_FILTER_KEYS.filter((key) => search[key] !== undefined).length
}

export function clearedGamesSearch(search: GamesSearch): GamesSearch {
  return {
    sort: search.sort,
    sortDirection: search.sortDirection,
    mode: search.mode,
  }
}

export function gamesFilterSnapshot({
  mode: _mode,
  ...filters
}: GamesSearch): FilterSnapshot {
  return filters
}

export function gamesSearchFromSnapshot(
  snapshot: FilterSnapshot,
  fallback: GamesSearch
): GamesSearch {
  return parseGamesSearch({
    ...snapshot,
    sort: snapshot.sort ?? fallback.sort,
    sortDirection: snapshot.sortDirection ?? fallback.sortDirection,
    mode: fallback.mode,
  })
}

export function rememberGamesSearch(search: GamesSearch): void {
  lastUsedSearch.write(search)
}

function hasGamesSearchParams(search: GamesSearchInput): boolean {
  return GAMES_SEARCH_KEYS.some((key) => search[key] !== undefined)
}

function withoutGamesSearchDefaults(search: GamesSearch): GamesSearch {
  const stripped: Partial<GamesSearch> = { ...search }
  const defaultedKeys = Object.keys(
    DEFAULT_SEARCH
  ) as (keyof typeof DEFAULT_SEARCH)[]
  for (const key of defaultedKeys) {
    if (stripped[key] === DEFAULT_SEARCH[key]) delete stripped[key]
  }
  return stripped as GamesSearch
}

export const stripGamesSearchDefaults: SearchMiddleware<GamesSearch> = ({
  search,
  next,
}) => withoutGamesSearchDefaults(next(search))

export const restoreLastGamesSearch: SearchMiddleware<GamesSearch> = ({
  search,
  next,
}) => {
  const destination = next(search)
  if (hasGamesSearchParams(destination) || hasGamesSearchParams(search)) {
    return destination
  }
  const stored = lastUsedSearch.read()
  if (stored === null) return destination
  return withoutGamesSearchDefaults(stored)
}
