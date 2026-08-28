import { badRequest } from "@server/core/errors"
import {
  DEFAULT_SORT,
  DEFAULT_SORT_DIRECTION,
  FILTER_LIMITS,
  type FilterSnapshot,
  type SortDirection,
  type SortOption,
} from "@shared/filters"
import type { CreatorType } from "@shared/games"
import { DAY_MS, epochMsFromDayKey } from "@shared/time"

const SCORE_SORTS = new Set<SortOption>([
  "acquisitionScore",
  "growthScore",
  "undervaluedScore",
  "revenue",
  "priceRange",
])

export function isScoreSort(sort: SortOption): boolean {
  return SCORE_SORTS.has(sort)
}

export interface NumericRange {
  min: number | null
  max: number | null
}

export interface DayRange {
  fromMs: number | null
  untilMs: number | null
}

type RangeKey =
  | "playing"
  | "peakCcu"
  | "visits"
  | "favorites"
  | "upVotes"
  | "downVotes"
  | "likeRatio"
  | "capacity"
  | "acquisitionScore"
  | "growthScore"
  | "undervaluedScore"

type DayRangeKey = "created" | "updated"

const SCORE_RANGE_KEYS = [
  "acquisitionScore",
  "growthScore",
  "undervaluedScore",
] as const satisfies readonly RangeKey[]

export interface NormalizedFilters {
  search: string | null
  searchCreator: boolean
  searchDescription: boolean
  genre: string | null
  sort: SortOption
  sortDirection: SortDirection
  creatorType: CreatorType | null
  verifiedOnly: boolean
  ranges: Record<RangeKey, NumericRange>
  days: Record<DayRangeKey, DayRange>
}

function numericRange(
  label: string,
  min: number | undefined,
  max: number | undefined,
  noOpMax: number | null = null
): NumericRange {
  if (min !== undefined && max !== undefined && min > max) {
    throw badRequest(`${label} filter minimum cannot exceed its maximum.`)
  }
  return {
    min: min !== undefined && min > 0 ? min : null,
    max: max !== undefined && (noOpMax === null || max < noOpMax) ? max : null,
  }
}

function dayBoundary(label: string, dayKey: string): number {
  const timestamp = epochMsFromDayKey(dayKey)
  if (timestamp === null) {
    throw badRequest(`${label} date must be formatted as YYYY-MM-DD.`)
  }
  return timestamp
}

function dayRange(
  label: string,
  after: string | undefined,
  before: string | undefined
): DayRange {
  if (after !== undefined && before !== undefined && after > before) {
    throw badRequest(`${label} date range start cannot be after its end.`)
  }
  return {
    fromMs: after === undefined ? null : dayBoundary(label, after),
    untilMs: before === undefined ? null : dayBoundary(label, before) + DAY_MS,
  }
}

function trimmedOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed !== undefined && trimmed.length > 0 ? trimmed : null
}

export function normalizeFilters(snapshot: FilterSnapshot): NormalizedFilters {
  return {
    search: trimmedOrNull(snapshot.search),
    searchCreator: snapshot.searchCreator === true,
    searchDescription: snapshot.searchDescription === true,
    genre: trimmedOrNull(snapshot.genre),
    sort: snapshot.sort ?? DEFAULT_SORT,
    sortDirection: snapshot.sortDirection ?? DEFAULT_SORT_DIRECTION,
    creatorType: snapshot.creatorType ?? null,
    verifiedOnly: snapshot.verifiedOnly === true,
    ranges: {
      playing: numericRange(
        "Playing",
        snapshot.minPlaying,
        snapshot.maxPlaying
      ),
      peakCcu: numericRange(
        "Peak CCU",
        snapshot.minPeakCcu,
        snapshot.maxPeakCcu
      ),
      visits: numericRange("Visits", snapshot.minVisits, snapshot.maxVisits),
      favorites: numericRange(
        "Favorites",
        snapshot.minFavorites,
        snapshot.maxFavorites
      ),
      upVotes: numericRange(
        "Up-votes",
        snapshot.minUpVotes,
        snapshot.maxUpVotes
      ),
      downVotes: numericRange(
        "Down-votes",
        snapshot.minDownVotes,
        snapshot.maxDownVotes
      ),
      likeRatio: numericRange(
        "Like ratio",
        snapshot.minLikeRatio,
        snapshot.maxLikeRatio,
        FILTER_LIMITS.ratio.maximum
      ),
      capacity: numericRange(
        "Capacity",
        snapshot.minCapacity,
        snapshot.maxCapacity
      ),
      acquisitionScore: numericRange(
        "Acquisition score",
        snapshot.minAcquisitionScore,
        snapshot.maxAcquisitionScore
      ),
      growthScore: numericRange(
        "Growth score",
        snapshot.minGrowthScore,
        snapshot.maxGrowthScore
      ),
      undervaluedScore: numericRange(
        "Undervalued score",
        snapshot.minUndervaluedScore,
        snapshot.maxUndervaluedScore
      ),
    },
    days: {
      created: dayRange(
        "Created",
        snapshot.createdAfter,
        snapshot.createdBefore
      ),
      updated: dayRange(
        "Updated",
        snapshot.updatedAfter,
        snapshot.updatedBefore
      ),
    },
  }
}

function isNoOpRange(range: NumericRange): boolean {
  return range.min === null && range.max === null
}

function isNoOpDayRange(range: DayRange): boolean {
  return range.fromMs === null && range.untilMs === null
}

export function isDefaultFilterState(filters: NormalizedFilters): boolean {
  return (
    filters.search === null &&
    filters.genre === null &&
    filters.creatorType === null &&
    !filters.verifiedOnly &&
    Object.values(filters.ranges).every(isNoOpRange) &&
    Object.values(filters.days).every(isNoOpDayRange)
  )
}

export function requiresScoreRow(filters: NormalizedFilters): boolean {
  return SCORE_RANGE_KEYS.some((key) => !isNoOpRange(filters.ranges[key]))
}
