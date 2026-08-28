import { useElementScrollRestoration } from "@tanstack/react-router"
import { useVirtualizer, type VirtualItem } from "@tanstack/react-virtual"
import { useEffect, type RefObject } from "react"

interface InfiniteRowsOptions {
  scrollRestorationId: string
  scrollRef: RefObject<HTMLDivElement | null>
  rowCount: number
  estimateSize: () => number
  getItemKey: (index: number) => string | number
  overscan: number
  initialMeasurementsCache?: VirtualItem[] | undefined
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void
}

export function useInfiniteRows({
  scrollRestorationId,
  scrollRef,
  rowCount,
  estimateSize,
  getItemKey,
  overscan,
  initialMeasurementsCache,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: InfiniteRowsOptions) {
  const scrollEntry = useElementScrollRestoration({ id: scrollRestorationId })

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize,
    getItemKey,
    overscan,
    ...(scrollEntry !== undefined && { initialOffset: scrollEntry.scrollY }),
    ...(initialMeasurementsCache !== undefined && { initialMeasurementsCache }),
  })

  const virtualRows = rowVirtualizer.getVirtualItems()
  const lastRowIndex = virtualRows.at(-1)?.index

  useEffect(() => {
    if (lastRowIndex === undefined) return
    if (lastRowIndex >= rowCount - 1 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage()
    }
  }, [lastRowIndex, rowCount, hasNextPage, isFetchingNextPage, fetchNextPage])

  return { rowVirtualizer, virtualRows }
}
