import {
  FILTER_LIMITS,
  type FilterSnapshot,
  type SortDirection,
  type SortOption,
} from "@shared/filters"
import { CREATOR_TYPES, type CreatorType } from "@shared/games"
import { Icons, type IconComponent } from "@web/lib/icons"

type NumericFilterKey = {
  [Key in keyof FilterSnapshot]-?: NonNullable<
    FilterSnapshot[Key]
  > extends number
    ? Key
    : never
}[keyof FilterSnapshot]

type DayFilterKey =
  | "createdAfter"
  | "createdBefore"
  | "updatedAfter"
  | "updatedBefore"

type RangeKind = "count" | "ratio" | "score"

export interface RangeFieldSpec {
  label: string
  kind: RangeKind
  minKey: NumericFilterKey
  maxKey: NumericFilterKey
  displayMax: number
  step: number
}

export interface DayRangeFieldSpec {
  label: string
  icon: IconComponent
  fromKey: DayFilterKey
  toKey: DayFilterKey
}

export type BrowseMode = "simple" | "advanced"

export function isBrowseMode(value: unknown): value is BrowseMode {
  return value === "simple" || value === "advanced"
}

export const SORT_LABELS = {
  playing: "Live CCU",
  peakCcu: "Peak CCU",
  visits: "Visits",
  favorites: "Favorites",
  votes: "Upvotes",
  likeRatio: "Like ratio",
  acquisitionScore: "Acquisition",
  growthScore: "Growth",
  undervaluedScore: "Undervalued",
  revenue: "Est. monthly",
  priceRange: "Price range",
  newest: "Indexed date",
  created: "Created date",
  updated: "Updated date",
} satisfies Record<SortOption, string>

export const SORT_DIRECTION_ICONS = {
  asc: Icons.SortAscending,
  desc: Icons.Sort,
} satisfies Record<SortDirection, IconComponent>

export const CREATOR_TYPE_LABELS = {
  User: "Individual",
  Group: "Group",
} satisfies Record<CreatorType, string>

const RANGE_DISPLAY_SCALE = {
  count: 1,
  ratio: 100,
  score: 1,
} satisfies Record<RangeKind, number>

export const METRIC_RANGES: readonly RangeFieldSpec[] = [
  {
    label: "Live CCU",
    kind: "count",
    minKey: "minPlaying",
    maxKey: "maxPlaying",
    displayMax: 100_000,
    step: 50,
  },
  {
    label: "Peak CCU",
    kind: "count",
    minKey: "minPeakCcu",
    maxKey: "maxPeakCcu",
    displayMax: 100_000,
    step: 50,
  },
  {
    label: "Visits",
    kind: "count",
    minKey: "minVisits",
    maxKey: "maxVisits",
    displayMax: 1_000_000_000,
    step: 100_000,
  },
  {
    label: "Favorites",
    kind: "count",
    minKey: "minFavorites",
    maxKey: "maxFavorites",
    displayMax: 10_000_000,
    step: 5_000,
  },
  {
    label: "Likes",
    kind: "count",
    minKey: "minUpVotes",
    maxKey: "maxUpVotes",
    displayMax: 5_000_000,
    step: 2_500,
  },
  {
    label: "Dislikes",
    kind: "count",
    minKey: "minDownVotes",
    maxKey: "maxDownVotes",
    displayMax: 1_000_000,
    step: 500,
  },
  {
    label: "Like ratio (%)",
    kind: "ratio",
    minKey: "minLikeRatio",
    maxKey: "maxLikeRatio",
    displayMax: 100,
    step: 1,
  },
  {
    label: "Server capacity",
    kind: "count",
    minKey: "minCapacity",
    maxKey: "maxCapacity",
    displayMax: 700,
    step: 1,
  },
]

export const SCORE_RANGES: readonly RangeFieldSpec[] = [
  {
    label: "Acquisition",
    kind: "score",
    minKey: "minAcquisitionScore",
    maxKey: "maxAcquisitionScore",
    displayMax: 10,
    step: 0.5,
  },
  {
    label: "Growth",
    kind: "score",
    minKey: "minGrowthScore",
    maxKey: "maxGrowthScore",
    displayMax: 10,
    step: 0.5,
  },
  {
    label: "Undervalued",
    kind: "score",
    minKey: "minUndervaluedScore",
    maxKey: "maxUndervaluedScore",
    displayMax: 10,
    step: 0.5,
  },
]

export const ALL_RANGES: readonly RangeFieldSpec[] = [
  ...METRIC_RANGES,
  ...SCORE_RANGES,
]

export const DAY_RANGES: readonly DayRangeFieldSpec[] = [
  {
    label: "Created date",
    icon: Icons.CalendarPlus,
    fromKey: "createdAfter",
    toKey: "createdBefore",
  },
  {
    label: "Updated date",
    icon: Icons.Clock,
    fromKey: "updatedAfter",
    toKey: "updatedBefore",
  },
]

export const DAY_FILTER_KEYS: readonly DayFilterKey[] = DAY_RANGES.flatMap(
  (spec) => [spec.fromKey, spec.toKey]
)

export const ACTIVE_FILTER_KEYS: readonly (keyof FilterSnapshot)[] = [
  "genre",
  "creatorType",
  "verifiedOnly",
  ...ALL_RANGES.flatMap((spec) => [spec.minKey, spec.maxKey]),
  ...DAY_FILTER_KEYS,
]

export function toDisplayValue(
  spec: RangeFieldSpec,
  stored: number | undefined
): number | undefined {
  if (stored === undefined) return undefined
  return Math.round(stored * RANGE_DISPLAY_SCALE[spec.kind] * 100) / 100
}

export function toStoredValue(
  spec: RangeFieldSpec,
  display: number | undefined
): number | undefined {
  if (display === undefined) return undefined
  const bounds = FILTER_LIMITS[spec.kind]
  const stored = display / RANGE_DISPLAY_SCALE[spec.kind]
  return Math.min(bounds.maximum, Math.max(bounds.minimum, stored))
}

export function isSortOption(value: unknown): value is SortOption {
  return typeof value === "string" && Object.hasOwn(SORT_LABELS, value)
}

export function isCreatorType(value: unknown): value is CreatorType {
  return CREATOR_TYPES.some((creatorType) => creatorType === value)
}
