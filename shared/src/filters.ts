import type { CreatorType } from "@shared/games"

export const SORT_OPTIONS = [
  "playing",
  "peakCcu",
  "visits",
  "favorites",
  "votes",
  "likeRatio",
  "newest",
  "created",
  "updated",
  "acquisitionScore",
  "growthScore",
  "undervaluedScore",
  "revenue",
  "priceRange",
] as const

export type SortOption = (typeof SORT_OPTIONS)[number]

export const SORT_DIRECTIONS = ["desc", "asc"] as const

export type SortDirection = (typeof SORT_DIRECTIONS)[number]

export const DEFAULT_SORT: SortOption = "playing"

export const DEFAULT_SORT_DIRECTION: SortDirection = "desc"

export const FILTER_LIMITS = {
  searchLength: 120,
  genreLength: 60,
  count: { minimum: 0, maximum: 2_000_000_000 },
  ratio: { minimum: 0, maximum: 1 },
  score: { minimum: 0, maximum: 10 },
} as const

export interface FilterSnapshot {
  search?: string
  searchCreator?: boolean
  searchDescription?: boolean
  genre?: string
  sort?: SortOption
  sortDirection?: SortDirection
  creatorType?: CreatorType
  verifiedOnly?: boolean
  minPlaying?: number
  maxPlaying?: number
  minVisits?: number
  maxVisits?: number
  minFavorites?: number
  maxFavorites?: number
  minUpVotes?: number
  maxUpVotes?: number
  minDownVotes?: number
  maxDownVotes?: number
  minLikeRatio?: number
  maxLikeRatio?: number
  minPeakCcu?: number
  maxPeakCcu?: number
  minCapacity?: number
  maxCapacity?: number
  createdAfter?: string
  createdBefore?: string
  updatedAfter?: string
  updatedBefore?: string
  minAcquisitionScore?: number
  maxAcquisitionScore?: number
  minGrowthScore?: number
  maxGrowthScore?: number
  minUndervaluedScore?: number
  maxUndervaluedScore?: number
}
