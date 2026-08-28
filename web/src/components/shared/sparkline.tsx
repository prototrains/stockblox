import { useId } from "react"

import { cn } from "@web/lib/utils"

const VIEW_WIDTH = 120
const VIEW_HEIGHT = 36
const VERTICAL_PADDING = 3

interface SparklineProps {
  data: readonly number[]
  positive: boolean
  className?: string
}

export function Sparkline({ data, positive, className }: SparklineProps) {
  const gradientId = useId()

  if (data.length < 2) {
    return (
      <div
        className={cn(
          "text-muted/70 text-2xs flex h-full items-center justify-center",
          className
        )}
      >
        Awaiting CCU history
      </div>
    )
  }

  const maximum = Math.max(...data)
  const minimum = Math.min(...data)
  const span = maximum - minimum || 1
  const plotHeight = VIEW_HEIGHT - VERTICAL_PADDING * 2

  const linePath = data
    .map((value, index) => {
      const positionX = (index / (data.length - 1)) * VIEW_WIDTH
      const positionY =
        VIEW_HEIGHT - VERTICAL_PADDING - ((value - minimum) / span) * plotHeight
      return `${index === 0 ? "M" : "L"}${positionX.toFixed(1)} ${positionY.toFixed(1)}`
    })
    .join(" ")
  const areaPath = `${linePath} L${VIEW_WIDTH} ${VIEW_HEIGHT} L0 ${VIEW_HEIGHT} Z`

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      preserveAspectRatio="none"
      className={cn(
        "h-full w-full",
        positive ? "text-success" : "text-danger",
        className
      )}
      aria-hidden
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
