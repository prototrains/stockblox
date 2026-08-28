import {
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react"

import {
  axisFormatter,
  axisTimeLabel,
  timeTicks,
  type ChartPlot,
} from "@web/components/ui/chart-core"
import { useElementSize } from "@web/lib/hooks/use-element-size"
import { cn } from "@web/lib/utils"

const X_TICK_SPACING = 92
const PILL_HEIGHT = 17
const PILL_CHAR_WIDTH = 6.4
const PILL_PADDING = 12
const TOOLTIP_FLIP_MARGIN = 168
const TOOLTIP_LIFT = 52
const TOOLTIP_BOTTOM_GUARD = 76

interface ChartSize {
  width: number
  height: number
}

interface ChartCanvasProps {
  summary: string
  className?: string | undefined
  children: (size: ChartSize) => ReactNode
}

export function ChartCanvas({
  summary,
  className,
  children,
}: ChartCanvasProps) {
  const { elementRef, width, height } = useElementSize<HTMLDivElement>()
  return (
    <div ref={elementRef} className={cn("relative", className)}>
      <p className="sr-only">{summary}</p>
      {width > 0 && height > 0 && children({ width, height })}
    </div>
  )
}

interface ChartPointer {
  pointerX: number
  pointerY: number
  inside: boolean
}

const IDLE_POINTER: ChartPointer = { pointerX: 0, pointerY: 0, inside: false }

export function useChartPointer() {
  const [pointer, setPointer] = useState(IDLE_POINTER)

  return {
    pointer,
    pointerHandlers: {
      onPointerMove: (event: ReactPointerEvent<SVGSVGElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect()
        setPointer({
          pointerX: event.clientX - bounds.left,
          pointerY: event.clientY - bounds.top,
          inside: true,
        })
      },
      onPointerLeave: () => {
        setPointer((current) => ({ ...current, inside: false }))
      },
    },
  }
}

export function ChartGrid({ plot }: { plot: ChartPlot }) {
  const formatValue = axisFormatter(plot.scale)
  const spanMs = plot.endMs - plot.startMs
  const xTicks = timeTicks(
    plot.startMs,
    plot.endMs,
    Math.max(2, Math.round(plot.innerWidth / X_TICK_SPACING))
  )
  return (
    <g>
      {plot.scale.ticks.map((tickValue) => {
        const tickY = plot.scaleY(tickValue)
        return (
          <g key={tickValue}>
            <line
              x1={plot.left}
              x2={plot.left + plot.innerWidth}
              y1={tickY}
              y2={tickY}
              stroke="var(--color-border)"
              strokeOpacity={tickValue === plot.scale.min ? 0.9 : 0.45}
            />
            <text
              x={plot.left + plot.innerWidth + 8}
              y={tickY}
              textAnchor="start"
              dominantBaseline="middle"
              className="fill-muted tabular"
              fontSize={11}
            >
              {formatValue(tickValue)}
            </text>
          </g>
        )
      })}
      {xTicks.map((tickTs) => (
        <text
          key={tickTs}
          x={plot.scaleX(tickTs)}
          y={plot.height - 8}
          textAnchor="middle"
          className="fill-muted"
          fontSize={11}
        >
          {axisTimeLabel(tickTs, spanMs)}
        </text>
      ))}
    </g>
  )
}

function pillWidth(label: string): number {
  return label.length * PILL_CHAR_WIDTH + PILL_PADDING
}

interface ChartPillProps {
  label: string
  left: number
  centerY: number
}

function ChartPill({ label, left, centerY }: ChartPillProps) {
  const width = pillWidth(label)
  return (
    <g>
      <rect
        x={left}
        y={centerY - PILL_HEIGHT / 2}
        width={width}
        height={PILL_HEIGHT}
        rx={4}
        className="fill-surface stroke-border"
      />
      <text
        x={left + width / 2}
        y={centerY}
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-foreground tabular"
        fontSize={11}
      >
        {label}
      </text>
    </g>
  )
}

interface ChartCrosshairProps {
  plot: ChartPlot
  positionX: number
  visible: boolean
  timeLabel?: string
}

export function ChartCrosshair({
  plot,
  positionX,
  visible,
  timeLabel,
}: ChartCrosshairProps) {
  const halfPill = timeLabel === undefined ? 0 : pillWidth(timeLabel) / 2
  const clampedCenter = Math.min(
    Math.max(positionX, halfPill),
    Math.max(plot.width - halfPill, halfPill)
  )
  return (
    <g
      className="transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none"
      style={{
        transform: `translateX(${positionX}px)`,
        opacity: visible ? 1 : 0,
      }}
    >
      <line
        x1={0}
        x2={0}
        y1={plot.top}
        y2={plot.baseline}
        stroke="var(--color-muted)"
        strokeOpacity={0.5}
        strokeDasharray="3 3"
      />
      {timeLabel !== undefined && (
        <ChartPill
          label={timeLabel}
          left={clampedCenter - positionX - halfPill}
          centerY={plot.height - 12}
        />
      )}
    </g>
  )
}

interface ChartValueLineProps {
  plot: ChartPlot
  positionY: number
  visible: boolean
  label: string
}

export function ChartValueLine({
  plot,
  positionY,
  visible,
  label,
}: ChartValueLineProps) {
  return (
    <g
      className="transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none"
      style={{
        transform: `translateY(${positionY}px)`,
        opacity: visible ? 1 : 0,
      }}
    >
      <line
        x1={plot.left}
        x2={plot.left + plot.innerWidth}
        y1={0}
        y2={0}
        stroke="var(--color-muted)"
        strokeOpacity={0.5}
        strokeDasharray="3 3"
      />
      <ChartPill
        label={label}
        left={plot.left + plot.innerWidth + 5}
        centerY={0}
      />
    </g>
  )
}

interface ChartMarkerProps {
  positionX: number
  positionY: number
  color: string
  visible: boolean
}

export function ChartMarker({
  positionX,
  positionY,
  color,
  visible,
}: ChartMarkerProps) {
  return (
    <circle
      r={4}
      fill={color}
      stroke="var(--color-surface)"
      strokeWidth={2}
      className="transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none"
      style={{
        transform: `translate(${positionX}px, ${positionY}px)`,
        opacity: visible ? 1 : 0,
      }}
    />
  )
}

export interface ChartTooltipRow {
  label: string
  value: string
  color: string
}

interface ChartTooltipProps {
  plot: ChartPlot
  positionX: number
  positionY: number
  visible: boolean
  title: string
  rows: readonly ChartTooltipRow[]
}

export function ChartTooltip({
  plot,
  positionX,
  positionY,
  visible,
  title,
  rows,
}: ChartTooltipProps) {
  const flipped = positionX > plot.width - TOOLTIP_FLIP_MARGIN
  const offsetY = Math.min(
    Math.max(positionY - TOOLTIP_LIFT, 0),
    Math.max(0, plot.height - TOOLTIP_BOTTOM_GUARD)
  )
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 z-10 transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none"
      style={{
        transform: `translate(${positionX}px, ${offsetY}px)`,
        opacity: visible ? 1 : 0,
      }}
    >
      <div
        className={cn(
          "bg-surface w-max rounded-md border px-2.5 py-1.5 text-xs shadow-md",
          flipped ? "-translate-x-[calc(100%+10px)]" : "translate-x-2.5"
        )}
      >
        <p className="text-muted select-none">{title}</p>
        {rows.map((row) => (
          <p key={row.label} className="mt-1 flex items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ background: row.color }}
            />
            <span className="text-muted select-none">{row.label}</span>
            <span className="tabular ml-auto font-medium">{row.value}</span>
          </p>
        ))}
      </div>
    </div>
  )
}

export function ChartEmpty({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "flex w-full items-center justify-center px-6 text-center",
        className
      )}
    >
      <p className="text-muted max-w-xs text-sm select-none">{children}</p>
    </div>
  )
}
