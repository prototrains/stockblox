import { useId } from "react"

import {
  ChartCanvas,
  ChartCrosshair,
  ChartGrid,
  ChartMarker,
  ChartTooltip,
  useChartPointer,
  type ChartTooltipRow,
} from "@web/components/ui/chart"
import {
  areaPath,
  chartPlot,
  linePath,
  nearestByX,
  niceScale,
  plotPoints,
  pointTimeLabel,
  splitSegments,
  type ChartPlot,
  type PlottedPoint,
  type TimePoint,
} from "@web/components/ui/chart-core"
import { formatFull } from "@web/lib/format"

const Y_STEP_COUNT = 4

export interface TimeSeriesEntry {
  label: string
  color: string
  points: readonly TimePoint[]
}

interface TimeSeriesChartProps {
  series: readonly TimeSeriesEntry[]
  startMs: number
  endMs: number
  gapMs: number
  zeroBased: boolean
  granularity: "hour" | "day"
  summary: string
  className?: string
}

export function TimeSeriesChart({
  series,
  startMs,
  endMs,
  gapMs,
  zeroBased,
  granularity,
  summary,
  className,
}: TimeSeriesChartProps) {
  return (
    <ChartCanvas summary={summary} className={className}>
      {({ width, height }) => (
        <TimeSeriesPlot
          series={series}
          startMs={startMs}
          endMs={endMs}
          gapMs={gapMs}
          zeroBased={zeroBased}
          granularity={granularity}
          width={width}
          height={height}
        />
      )}
    </ChartCanvas>
  )
}

interface TimeSeriesPlotProps {
  series: readonly TimeSeriesEntry[]
  startMs: number
  endMs: number
  gapMs: number
  zeroBased: boolean
  granularity: "hour" | "day"
  width: number
  height: number
}

function TimeSeriesPlot({
  series,
  startMs,
  endMs,
  gapMs,
  zeroBased,
  granularity,
  width,
  height,
}: TimeSeriesPlotProps) {
  const gradientId = useId()
  const { pointer, pointerHandlers } = useChartPointer()

  const values = series.flatMap((entry) =>
    entry.points.map((point) => point.value)
  )
  const highest = values.length > 0 ? Math.max(...values) : 1
  const lowest = values.length > 0 ? Math.min(...values) : 0
  const scale = niceScale(
    zeroBased ? Math.min(0, lowest) : lowest,
    highest,
    Y_STEP_COUNT
  )
  const plot = chartPlot({ width, height, startMs, endMs, scale })
  const plotted = series.map((entry) => plotPoints(entry.points, plot))
  const hoverGrid = plotted.find((points) => points.length > 0) ?? []
  const anchor = nearestByX(hoverGrid, pointer.pointerX)
  const hoveredTs = anchor?.ts ?? null
  const hovered = plotted.map(
    (points) => points.find((point) => point.ts === hoveredTs) ?? null
  )
  const active = pointer.inside && anchor !== null
  const filled = zeroBased && series.length === 1
  const rows: ChartTooltipRow[] = []
  for (const [index, point] of hovered.entries()) {
    const entry = series[index]
    if (point === null || entry === undefined) continue
    rows.push({
      label: entry.label,
      value: formatFull(point.value),
      color: entry.color,
    })
  }

  return (
    <>
      <svg
        width={width}
        height={height}
        className="absolute inset-0"
        aria-hidden
        {...pointerHandlers}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={series[0]?.color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={series[0]?.color} stopOpacity={0} />
          </linearGradient>
        </defs>

        <ChartGrid plot={plot} />

        {plotted.map((points, seriesIndex) => {
          const entry = series[seriesIndex]
          if (entry === undefined) return null
          return (
            <SeriesMarks
              key={entry.label}
              points={points}
              color={entry.color}
              gapMs={gapMs}
              plot={plot}
              fillId={filled ? gradientId : null}
            />
          )
        })}

        <ChartCrosshair
          plot={plot}
          positionX={anchor?.positionX ?? 0}
          visible={active}
        />
        {hovered.map((point, seriesIndex) => {
          const entry = series[seriesIndex]
          if (entry === undefined) return null
          return (
            <ChartMarker
              key={entry.label}
              positionX={point?.positionX ?? 0}
              positionY={point?.positionY ?? 0}
              color={entry.color}
              visible={active && point !== null}
            />
          )
        })}
      </svg>

      <ChartTooltip
        plot={plot}
        positionX={anchor?.positionX ?? 0}
        positionY={anchor?.positionY ?? 0}
        visible={active}
        title={hoveredTs === null ? "" : pointTimeLabel(hoveredTs, granularity)}
        rows={rows}
      />
    </>
  )
}

interface SeriesMarksProps {
  points: readonly PlottedPoint[]
  color: string
  gapMs: number
  plot: ChartPlot
  fillId: string | null
}

function SeriesMarks({ points, color, gapMs, plot, fillId }: SeriesMarksProps) {
  const segments = splitSegments(points, gapMs)
  const lastPoint = points.at(-1)
  return (
    <g>
      {fillId !== null &&
        segments.map((segment, segmentIndex) => (
          <path
            key={segmentIndex}
            d={areaPath(segment, plot.baseline)}
            fill={`url(#${fillId})`}
          />
        ))}
      {segments.map((segment, segmentIndex) =>
        segment.length === 1 ? (
          <circle
            key={segmentIndex}
            cx={segment[0]?.positionX}
            cy={segment[0]?.positionY}
            r={2.5}
            fill={color}
          />
        ) : (
          <path
            key={segmentIndex}
            d={linePath(segment)}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )
      )}
      {lastPoint !== undefined && (
        <circle
          cx={lastPoint.positionX}
          cy={lastPoint.positionY}
          r={4}
          fill={color}
          stroke="var(--color-card)"
          strokeWidth={2}
        />
      )}
    </g>
  )
}
