import { Spinner } from "@web/components/ui/spinner"
import { cn } from "@web/lib/utils"

interface InfiniteGamesFooterProps {
  loadedCount: number
  hasNextPage: boolean
  isFetchingNextPage: boolean
  className?: string
}

export function InfiniteGamesFooter({
  loadedCount,
  hasNextPage,
  isFetchingNextPage,
  className,
}: InfiniteGamesFooterProps) {
  return (
    <div
      aria-live="polite"
      className={cn("flex h-12 items-center justify-center", className)}
    >
      {isFetchingNextPage ? (
        <span className="text-muted flex items-center gap-2 text-sm select-none">
          <Spinner className="size-4" />
          Loading more games
        </span>
      ) : !hasNextPage && loadedCount > 0 ? (
        <span className="text-muted text-xs select-none">
          End of results · {loadedCount} games
        </span>
      ) : null}
    </div>
  )
}
