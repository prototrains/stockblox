import { Link } from "@tanstack/react-router"
import { useRef } from "react"

import type { SortDirection, SortOption } from "@shared/filters"
import { GameIcon } from "@web/components/shared/game-visuals"
import { InfiniteGamesFooter } from "@web/components/shared/infinite-games-footer"
import { Skeleton } from "@web/components/ui/skeleton"
import { SORT_DIRECTION_ICONS } from "@web/features/browse/filter-fields"
import {
  visibleTableColumns,
  type TableColumnId,
  type TableColumnSpec,
} from "@web/features/browse/table-columns"
import type { GameListItem } from "@web/features/games/queries"
import { useInfiniteRows } from "@web/lib/hooks/use-infinite-rows"
import { Icons } from "@web/lib/icons"
import { cn, type CssVarStyle } from "@web/lib/utils"

const ROW_HEIGHT = 38
const ROW_OVERSCAN = 10
const GAME_COLUMN_WIDTH = 260
const SKELETON_ROW_COUNT = 12

function tableStyle(columns: readonly TableColumnSpec[]): CssVarStyle {
  const widths = [GAME_COLUMN_WIDTH, ...columns.map((column) => column.width)]
  return {
    "--games-table-row": `${ROW_HEIGHT}px`,
    "--games-table-width": `${widths.reduce((total, width) => total + width, 0)}px`,
    "--games-table-columns": widths.map((width) => `${width}px`).join(" "),
  }
}

interface GamesTableHeaderProps {
  columns: readonly TableColumnSpec[]
  sort: SortOption
  sortDirection: SortDirection
  onSortChange: (sort: SortOption) => void
}

function GamesTableHeader({
  columns,
  sort,
  sortDirection,
  onSortChange,
}: GamesTableHeaderProps) {
  const SortDirectionIcon = SORT_DIRECTION_ICONS[sortDirection]

  return (
    <div role="rowgroup" className="bg-background sticky top-0 z-20">
      <div
        role="row"
        className="grid h-9 grid-cols-(--games-table-columns) border-b"
      >
        <div
          role="columnheader"
          className="bg-background text-muted text-2xs sticky left-0 z-10 flex items-center border-r px-3 font-semibold tracking-wider uppercase select-none"
        >
          Game
        </div>
        {columns.map((column) => {
          const columnSort: SortOption | null = column.sort
          if (columnSort === null) {
            return (
              <div
                key={column.id}
                role="columnheader"
                className={cn(
                  "text-muted text-2xs flex items-center px-3 font-semibold tracking-wider uppercase select-none",
                  column.align === "end" && "justify-end"
                )}
              >
                {column.label}
              </div>
            )
          }
          const active = columnSort === sort
          return (
            <div
              key={column.id}
              role="columnheader"
              aria-sort={
                active
                  ? sortDirection === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
              }
              className="flex min-w-0"
            >
              <button
                type="button"
                onClick={() => onSortChange(columnSort)}
                className={cn(
                  "hover:text-foreground focus-visible:ring-ring/50 text-2xs flex w-full items-center gap-1 px-3 font-semibold tracking-wider uppercase outline-hidden transition-colors select-none focus-visible:ring-3",
                  active ? "text-foreground" : "text-muted",
                  column.align === "end" && "justify-end"
                )}
              >
                <span className="truncate">{column.label}</span>
                {active && (
                  <SortDirectionIcon className="size-3 shrink-0" aria-hidden />
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function GameIdentityCell({ game }: { game: GameListItem }) {
  return (
    <div
      role="cell"
      className="bg-background group-hover:bg-surface sticky left-0 z-10 flex min-w-0 items-center gap-2 border-r px-3"
    >
      <GameIcon
        name={game.name}
        src={game.iconUrl}
        className="text-2xs size-7 shrink-0 rounded-md"
      />
      <Link
        to="/games/$universeId"
        params={{ universeId: game.universeId }}
        className="group/name min-w-0 flex-1 outline-hidden"
      >
        <span className="block truncate text-xs font-medium group-hover/name:underline group-focus-visible/name:underline">
          {game.name}
        </span>
        <span className="text-muted text-2xs flex items-center gap-1">
          <span className="truncate">{game.creatorName}</span>
          {game.creatorVerified && (
            <Icons.RobloxVerified className="size-3 shrink-0" aria-hidden />
          )}
        </span>
      </Link>
    </div>
  )
}

interface GamesTableProps {
  scrollRestorationId: string
  games: readonly GameListItem[]
  columns: readonly TableColumnId[]
  sort: SortOption
  sortDirection: SortDirection
  onSortChange: (sort: SortOption) => void
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void
}

export function GamesTable({
  scrollRestorationId,
  games,
  columns,
  sort,
  sortDirection,
  onSortChange,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: GamesTableProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const visibleColumns = visibleTableColumns(columns)

  const { rowVirtualizer, virtualRows } = useInfiniteRows({
    scrollRestorationId,
    scrollRef,
    rowCount: games.length,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => games[index]?.universeId ?? index,
    overscan: ROW_OVERSCAN,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  })

  const bodyStyle: CssVarStyle = {
    "--games-table-body-height": `${rowVirtualizer.getTotalSize()}px`,
  }

  return (
    <div
      ref={scrollRef}
      data-scroll-restoration-id={scrollRestorationId}
      className="min-h-0 flex-1 overflow-auto rounded-xl border"
    >
      <div
        role="table"
        aria-label="Games"
        aria-rowcount={games.length}
        style={tableStyle(visibleColumns)}
        className="w-(--games-table-width) min-w-full"
      >
        <GamesTableHeader
          columns={visibleColumns}
          sort={sort}
          sortDirection={sortDirection}
          onSortChange={onSortChange}
        />
        <div
          role="rowgroup"
          style={bodyStyle}
          className="relative h-(--games-table-body-height)"
        >
          {virtualRows.map((virtualRow) => {
            const game = games[virtualRow.index]
            if (game === undefined) return null
            const rowStyle: CssVarStyle = {
              "--row-offset": `${virtualRow.start}px`,
            }
            return (
              <div
                key={virtualRow.key}
                role="row"
                aria-rowindex={virtualRow.index + 1}
                style={rowStyle}
                className="group hover:bg-surface absolute top-(--row-offset) left-0 grid h-(--games-table-row) w-full grid-cols-(--games-table-columns) items-center border-b"
              >
                <GameIdentityCell game={game} />
                {visibleColumns.map((column) => (
                  <div
                    key={column.id}
                    role="cell"
                    className={cn(
                      "tabular truncate px-3 text-xs",
                      column.align === "end" && "text-right"
                    )}
                  >
                    {column.cell(game)}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <InfiniteGamesFooter
        className="sticky left-0"
        loadedCount={games.length}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
      />
    </div>
  )
}

export function GamesTableSkeleton({
  columns,
}: {
  columns: readonly TableColumnId[]
}) {
  const visibleColumns = visibleTableColumns(columns)

  return (
    <div className="overflow-hidden rounded-xl border">
      <div
        style={tableStyle(visibleColumns)}
        className="w-(--games-table-width) min-w-full"
      >
        <div className="grid h-9 grid-cols-(--games-table-columns) border-b" />
        {Array.from({ length: SKELETON_ROW_COUNT }, (_unused, index) => (
          <div
            key={index}
            className="grid h-(--games-table-row) grid-cols-(--games-table-columns) items-center border-b"
          >
            <div className="flex items-center gap-2 px-3">
              <Skeleton className="size-7 rounded-md" />
              <Skeleton className="h-3 w-32" />
            </div>
            {visibleColumns.map((column) => (
              <div key={column.id} className="px-3">
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
