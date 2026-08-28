import type { ReactNode } from "react"

import { FallbackImage } from "@web/components/shared/fallback-image"
import { Icons } from "@web/lib/icons"
import { gameInitials } from "@web/lib/roblox"
import { cn } from "@web/lib/utils"

interface GameIconProps {
  name: string
  src: string | null
  className?: string
}

export function GameIcon({ name, src, className }: GameIconProps) {
  return (
    <div
      className={cn(
        "text-foreground relative flex items-center justify-center overflow-hidden rounded-xl bg-white/8 font-semibold select-none",
        className
      )}
    >
      <FallbackImage
        sources={[src]}
        fallback={<span>{gameInitials(name)}</span>}
        className="pointer-events-none absolute inset-0 size-full object-cover select-none"
        loading="lazy"
        draggable={false}
      />
    </div>
  )
}

interface GameBannerProps {
  src: string | null
  fallbackSrc?: string | null
  className?: string
  children?: ReactNode
}

export function GameBanner({
  src,
  fallbackSrc = null,
  className,
  children,
}: GameBannerProps) {
  return (
    <div
      className={cn("relative isolate overflow-hidden bg-white/8", className)}
    >
      <FallbackImage
        sources={[src, fallbackSrc]}
        fallback={
          <div className="text-muted/40 absolute inset-0 flex items-center justify-center">
            <Icons.Gamepad className="size-10" aria-hidden />
          </div>
        }
        className="pointer-events-none absolute inset-0 size-full object-cover select-none"
        loading="lazy"
        draggable={false}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-black/55 to-transparent" />
      {children}
    </div>
  )
}
