import type { ReactNode } from "react"

import type { SortOption } from "@shared/filters"
import { DAY_MS } from "@shared/time"
import { lastUsedValue } from "@web/features/browse/last-used"
import type { GameListItem } from "@web/features/games/queries"
import {
  formatCompact,
  formatDate,
  formatFull,
  formatPercent,
  formatRelativeTime,
  formatScore,
  formatUsd,
  MISSING_VALUE,
} from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { cn } from "@web/lib/utils"

const TABLE_COLUMNS_STORAGE_KEY = "stockblox.games.table-columns"

const TABLE_COLUMN_IDS = [
  "genre",
  "playing",
  "peakCcu",
  "trend",
  "visits",
  "visitsPerDay",
  "favorites",
  "upVotes",
  "downVotes",
  "likeRatio",
  "acquisitionScore",
  "growthScore",
  "undervaluedScore",
  "revenue",
  "priceRange",
  "createdAt",
  "updatedAt",
] as const

export type TableColumnId = (typeof TABLE_COLUMN_IDS)[number]

export interface TableColumnSpec {
  id: TableColumnId
  label: string
  width: number
  align: "start" | "end"
  sort: SortOption | null
  cell: (game: GameListItem) => ReactNode
}

function countCell(value: number): ReactNode {
  return <span title={formatFull(value)}>{formatCompact(value)}</span>
}

function trendCell(trend: number | null): ReactNode {
  if (trend === null) return MISSING_VALUE
  return (
    <span
      className={cn("font-medium", trend >= 0 ? "text-success" : "text-danger")}
    >
      {trend >= 0 ? "+" : ""}
      {trend.toFixed(0)}%
    </span>
  )
}

const STRONG_SCORE = 7
const MODERATE_SCORE = 4

function scoreCell(value: number | null | undefined): ReactNode {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return MISSING_VALUE
  }
  return (
    <span
      className={cn(
        "font-medium",
        value >= STRONG_SCORE
          ? "text-success"
          : value >= MODERATE_SCORE
            ? "text-foreground"
            : "text-muted"
      )}
    >
      {formatScore(value)}
    </span>
  )
}

function VisitsPerDayCell({ game }: { game: GameListItem }): ReactNode {
  const now = useNow()
  if (game.createdAt === null) return MISSING_VALUE
  const days = (now - game.createdAt) / DAY_MS
  return countCell(days < 1 ? game.visits : Math.round(game.visits / days))
}

function UpdatedCell({ game }: { game: GameListItem }): ReactNode {
  const now = useNow()
  return (
    <span title={formatDate(game.updatedAt)}>
      {formatRelativeTime(game.updatedAt, now)}
    </span>
  )
}

function priceRangeCell(game: GameListItem): ReactNode {
  if (game.priceRangeLow === null || game.priceRangeHigh === null) {
    return MISSING_VALUE
  }
  return `${formatUsd(game.priceRangeLow)} - ${formatUsd(game.priceRangeHigh)}`
}

export const TABLE_COLUMNS: readonly TableColumnSpec[] = [
  {
    id: "genre",
    label: "Genre",
    width: 128,
    align: "start",
    sort: null,
    cell: (game) => game.genre || "Unsorted",
  },
  {
    id: "playing",
    label: "CCU",
    width: 88,
    align: "end",
    sort: "playing",
    cell: (game) => countCell(game.playing),
  },
  {
    id: "peakCcu",
    label: "Peak CCU",
    width: 96,
    align: "end",
    sort: "peakCcu",
    cell: (game) => countCell(game.peakCcu),
  },
  {
    id: "trend",
    label: "CCU trend",
    width: 96,
    align: "end",
    sort: null,
    cell: (game) => trendCell(game.ccuTrend),
  },
  {
    id: "visits",
    label: "Visits",
    width: 96,
    align: "end",
    sort: "visits",
    cell: (game) => countCell(game.visits),
  },
  {
    id: "visitsPerDay",
    label: "Visits/day",
    width: 100,
    align: "end",
    sort: null,
    cell: (game) => <VisitsPerDayCell game={game} />,
  },
  {
    id: "favorites",
    label: "Favorites",
    width: 96,
    align: "end",
    sort: "favorites",
    cell: (game) => countCell(game.favoritedCount),
  },
  {
    id: "upVotes",
    label: "Likes",
    width: 88,
    align: "end",
    sort: "votes",
    cell: (game) => countCell(game.upVotes),
  },
  {
    id: "downVotes",
    label: "Dislikes",
    width: 92,
    align: "end",
    sort: null,
    cell: (game) => countCell(game.downVotes),
  },
  {
    id: "likeRatio",
    label: "Like ratio",
    width: 96,
    align: "end",
    sort: "likeRatio",
    cell: (game) => formatPercent(game.likeRatio, 1),
  },
  {
    id: "acquisitionScore",
    label: "Acquisition",
    width: 104,
    align: "end",
    sort: "acquisitionScore",
    cell: (game) => scoreCell(game.acquisitionScore),
  },
  {
    id: "growthScore",
    label: "Growth",
    width: 88,
    align: "end",
    sort: "growthScore",
    cell: (game) => scoreCell(game.growthScore),
  },
  {
    id: "undervaluedScore",
    label: "Undervalued",
    width: 108,
    align: "end",
    sort: "undervaluedScore",
    cell: (game) => scoreCell(game.undervaluedScore),
  },
  {
    id: "revenue",
    label: "Est. monthly",
    width: 112,
    align: "end",
    sort: "revenue",
    cell: (game) => (
      <span className="font-medium">{formatUsd(game.estimatedMonthlyUsd)}</span>
    ),
  },
  {
    id: "priceRange",
    label: "Price range",
    width: 136,
    align: "end",
    sort: "priceRange",
    cell: priceRangeCell,
  },
  {
    id: "createdAt",
    label: "Created",
    width: 112,
    align: "end",
    sort: "created",
    cell: (game) => formatDate(game.createdAt),
  },
  {
    id: "updatedAt",
    label: "Updated",
    width: 100,
    align: "end",
    sort: "updated",
    cell: (game) => <UpdatedCell game={game} />,
  },
]

export const DEFAULT_TABLE_COLUMNS: readonly TableColumnId[] = [
  "playing",
  "peakCcu",
  "trend",
  "visits",
  "favorites",
  "likeRatio",
  "acquisitionScore",
  "growthScore",
  "undervaluedScore",
  "revenue",
  "priceRange",
  "updatedAt",
]

function isTableColumnId(value: unknown): value is TableColumnId {
  return TABLE_COLUMN_IDS.some((columnId) => columnId === value)
}

const lastUsedColumns = lastUsedValue<readonly TableColumnId[]>(
  TABLE_COLUMNS_STORAGE_KEY,
  (stored) => (Array.isArray(stored) ? stored.filter(isTableColumnId) : null)
)

export function loadTableColumns(): readonly TableColumnId[] {
  return lastUsedColumns.read() ?? DEFAULT_TABLE_COLUMNS
}

export function rememberTableColumns(columns: readonly TableColumnId[]): void {
  lastUsedColumns.write(columns)
}

export function visibleTableColumns(
  columns: readonly TableColumnId[]
): readonly TableColumnSpec[] {
  return TABLE_COLUMNS.filter((column) => columns.includes(column.id))
}
