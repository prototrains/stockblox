import type { VirtualItem } from "@tanstack/react-virtual"
import {
  useEffect,
  useEffectEvent,
  useRef,
  type ComponentType,
  type ReactNode,
} from "react"

import { GameCard } from "@web/components/shared/game-card"
import { InfiniteGamesFooter } from "@web/components/shared/infinite-games-footer"
import { Skeleton } from "@web/components/ui/skeleton"
import type { GameCard as GameCardData } from "@web/features/games/queries"
import { useColumnCount } from "@web/lib/hooks/use-column-count"
import { useInfiniteRows } from "@web/lib/hooks/use-infinite-rows"
import type { CssVarStyle } from "@web/lib/utils"

const ESTIMATED_ROW_HEIGHT = 332
const ROW_OVERSCAN = 3

interface RowMeasurements {
  columnCount: number
  rows: VirtualItem[]
}

const pendingRowMeasurements = new Map<string, RowMeasurements>()

function columnTrackStyle(columnCount: number): CssVarStyle {
  return { "--game-grid-columns": `repeat(${columnCount}, minmax(0, 1fr))` }
}

function MeasuredGrid({ children }: { children: ReactNode }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const columnCount = useColumnCount(gridRef)

  return (
    <div
      ref={gridRef}
      style={columnTrackStyle(columnCount)}
      className="grid grid-cols-(--game-grid-columns) gap-4"
    >
      {children}
    </div>
  )
}

function GameCardSkeleton() {
  return (
    <div className="bg-surface overflow-hidden rounded-xl border">
      <Skeleton className="h-28 rounded-none" />
      <div className="flex gap-3 px-3.5">
        <Skeleton className="ring-surface -mt-7 size-14 rounded-xl ring-4" />
        <div className="flex-1 space-y-2 pt-3">
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 px-3.5 pt-3">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
      <div className="space-y-2 px-3.5 pt-3 pb-4">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    </div>
  )
}

export function GameCardGrid({ games }: { games: readonly GameCardData[] }) {
  return (
    <MeasuredGrid>
      {games.map((game) => (
        <GameCard key={game.universeId} game={game} />
      ))}
    </MeasuredGrid>
  )
}

export function GameCardGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <MeasuredGrid>
      {Array.from({ length: count }, (_unused, index) => (
        <GameCardSkeleton key={index} />
      ))}
    </MeasuredGrid>
  )
}

interface InfiniteGameCardGridProps<TGame extends GameCardData> {
  scrollRestorationId: string
  games: readonly TGame[]
  cardFooter?: ComponentType<{ game: TGame }>
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void
}

export function InfiniteGameCardGrid<TGame extends GameCardData>({
  scrollRestorationId,
  games,
  cardFooter: CardFooter,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: InfiniteGameCardGridProps<TGame>) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const restoredMeasurements = pendingRowMeasurements.get(scrollRestorationId)
  const columnCount = useColumnCount(
    scrollRef,
    restoredMeasurements?.columnCount
  )
  const rowCount = Math.ceil(games.length / columnCount)

  const { rowVirtualizer, virtualRows } = useInfiniteRows({
    scrollRestorationId,
    scrollRef,
    rowCount,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    getItemKey: (rowIndex) => `${columnCount}:${rowIndex}`,
    overscan: ROW_OVERSCAN,
    initialMeasurementsCache: restoredMeasurements?.rows,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  })

  const consumeMeasurements = useEffectEvent(() => {
    pendingRowMeasurements.delete(scrollRestorationId)
  })

  const rememberMeasurements = useEffectEvent(() => {
    pendingRowMeasurements.set(scrollRestorationId, {
      columnCount,
      rows: rowVirtualizer.takeSnapshot(),
    })
  })

  useEffect(() => {
    consumeMeasurements()
    return () => rememberMeasurements()
  }, [])

  const sizerStyle: CssVarStyle = {
    "--grid-total-height": `${rowVirtualizer.getTotalSize()}px`,
  }

  return (
    <div
      ref={scrollRef}
      data-scroll-restoration-id={scrollRestorationId}
      className="min-h-0 flex-1 scrollbar-gutter-stable overflow-y-auto p-3"
    >
      <div
        style={sizerStyle}
        className="relative h-(--grid-total-height) w-full"
      >
        {virtualRows.map((virtualRow) => {
          const start = virtualRow.index * columnCount
          const rowStyle: CssVarStyle = {
            ...columnTrackStyle(columnCount),
            "--row-offset": `${virtualRow.start}px`,
          }
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={rowVirtualizer.measureElement}
              style={rowStyle}
              className="absolute top-0 left-0 grid w-full translate-y-(--row-offset) grid-cols-(--game-grid-columns) gap-4 pb-4 has-[:hover]:z-10"
            >
              {games.slice(start, start + columnCount).map((game) => (
                <GameCard
                  key={game.universeId}
                  game={game}
                  footer={
                    CardFooter === undefined ? undefined : (
                      <CardFooter game={game} />
                    )
                  }
                />
              ))}
            </div>
          )
        })}
      </div>
      <InfiniteGamesFooter
        loadedCount={games.length}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
      />
    </div>
  )
}
