import type { MouseEvent } from "react"

import { Button } from "@web/components/ui/button"
import { useWatchToggle } from "@web/features/library/annotation-actions"
import { Icons } from "@web/lib/icons"

interface WatchlistButtonProps {
  universeId: number
  gameName: string
  variant?: "overlay" | "inline"
  className?: string
}

export function WatchlistButton({
  universeId,
  gameName,
  variant = "overlay",
  className,
}: WatchlistButtonProps) {
  const watch = useWatchToggle(universeId, gameName)

  function handleClick(event: MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    watch.toggle()
  }

  const icon = watch.isWatched ? (
    <Icons.BookmarkFilled aria-hidden />
  ) : (
    <Icons.Bookmark aria-hidden />
  )
  const label = watch.isWatched ? "Remove from watchlist" : "Add to watchlist"

  if (variant === "inline") {
    return (
      <Button
        variant={watch.isWatched ? "secondary" : "outline"}
        icon={icon}
        loading={watch.isPending}
        onClick={handleClick}
        aria-pressed={watch.isWatched}
        aria-label={label}
        className={className}
      >
        Watchlist
      </Button>
    )
  }

  return (
    <Button
      size="sm"
      iconOnly
      variant={watch.isWatched ? "default" : "secondary"}
      icon={icon}
      loading={watch.isPending}
      onClick={handleClick}
      aria-pressed={watch.isWatched}
      aria-label={label}
      className={className}
    />
  )
}
