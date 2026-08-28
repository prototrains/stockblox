import { format } from "date-fns"

import { DAY_MS } from "@shared/time"
import {
  ChartCanvas,
  ChartCrosshair,
  ChartGrid,
  ChartValueLine,
  useChartPointer,
} from "@web/components/ui/chart"
import {
  chartPlot,
  nearestByX,
  niceScale,
  pointTimeLabel,
} from "@web/components/ui/chart-core"
import { formatCompact, formatPercent } from "@web/lib/format"
import { cn } from "@web/lib/utils"

const Y_STEP_COUNT = 4
const MAX_BODY_WIDTH = 18
const MIN_BODY_HEIGHT = 2

interface CandlePoint {
  dayTs: number
  open: number
  high: number
  low: number
  close: number
  source: "hourly" | "daily"
}

interface PlottedCandle extends CandlePoint {
  color: string
  positionX: number
  bodyTop: number
  bodyHeight: number
  highY: number
  lowY: number
}

interface CandleChartProps {
  candles: readonly CandlePoint[]
  summary: string
  className?: string
}

export function CandleChart({ candles, summary, className }: CandleChartProps) {
  return (
    <ChartCanvas summary={summary} className={className}>
      {({ width, height }) => (
        <CandlePlot candles={candles} width={width} height={height} />
      )}
    </ChartCanvas>
  )
}

function candleColor(candle: CandlePoint): string {
  if (candle.source === "daily") return "var(--color-muted)"
  return candle.close >= candle.open
    ? "var(--color-success)"
    : "var(--color-danger)"
}

interface CandlePlotProps {
  candles: readonly CandlePoint[]
  width: number
  height: number
}

function CandlePlot({ candles, width, height }: CandlePlotProps) {
  const { pointer, pointerHandlers } = useChartPointer()

  const startMs = candles[0]?.dayTs ?? 0
  const endMs = (candles.at(-1)?.dayTs ?? 0) + DAY_MS
  const lowest =
    candles.length > 0 ? Math.min(...candles.map((entry) => entry.low)) : 0
  const highest =
    candles.length > 0 ? Math.max(...candles.map((entry) => entry.high)) : 1
  const scale = niceScale(lowest, highest, Y_STEP_COUNT)
  const plot = chartPlot({ width, height, startMs, endMs, scale })
  const slotWidth = plot.scaleX(startMs + DAY_MS) - plot.scaleX(startMs)
  const bodyWidth = Math.max(1, Math.min(MAX_BODY_WIDTH, slotWidth - 2))

  const plotted: PlottedCandle[] = candles.map((candle) => {
    const openY = plot.scaleY(candle.open)
    const closeY = plot.scaleY(candle.close)
    return {
      ...candle,
      color: candleColor(candle),
      positionX: plot.scaleX(candle.dayTs + DAY_MS / 2),
      bodyTop: Math.min(openY, closeY),
      bodyHeight: Math.max(MIN_BODY_HEIGHT, Math.abs(closeY - openY)),
      highY: plot.scaleY(candle.high),
      lowY: plot.scaleY(candle.low),
    }
  })

  const hovered = nearestByX(plotted, pointer.pointerX)
  const active = pointer.inside && hovered !== null
  const readout = (active ? hovered : plotted.at(-1)) ?? null
  const clampedPointerY = Math.min(
    Math.max(pointer.pointerY, plot.top),
    plot.baseline
  )

  return (
    <>
      <svg
        width={width}
        height={height}
        className="absolute inset-0"
        aria-hidden
        {...pointerHandlers}
      >
        <ChartGrid plot={plot} />
        <CandleMarks candles={plotted} bodyWidth={bodyWidth} />
        <ChartValueLine
          plot={plot}
          positionY={clampedPointerY}
          visible={active}
          label={formatCompact(Math.round(plot.valueAt(clampedPointerY)))}
        />
        <ChartCrosshair
          plot={plot}
          positionX={hovered?.positionX ?? 0}
          visible={active}
          timeLabel={
            hovered === null ? "" : pointTimeLabel(hovered.dayTs, "day")
          }
        />
      </svg>
      {readout !== null && <CandleReadout candle={readout} />}
    </>
  )
}

function CandleMarks({
  candles,
  bodyWidth,
}: {
  candles: readonly PlottedCandle[]
  bodyWidth: number
}) {
  return (
    <g>
      {candles.map((candle) => (
        <g key={candle.dayTs}>
          <line
            x1={candle.positionX}
            x2={candle.positionX}
            y1={candle.highY}
            y2={candle.lowY}
            stroke={candle.color}
          />
          <rect
            x={candle.positionX - bodyWidth / 2}
            y={candle.bodyTop}
            width={bodyWidth}
            height={candle.bodyHeight}
            rx={bodyWidth > 6 ? 1 : 0}
            fill={candle.color}
          />
        </g>
      ))}
    </g>
  )
}

function CandleReadout({ candle }: { candle: PlottedCandle }) {
  const change =
    candle.open === 0 ? 0 : (candle.close - candle.open) / candle.open
  const rising = candle.close >= candle.open
  return (
    <div className="bg-surface/85 text-2xs pointer-events-none absolute top-0 left-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded px-1">
      <span className="text-muted select-none">
        {format(candle.dayTs, "MMM d, yyyy")}
      </span>
      <ReadoutValue label="O" value={candle.open} />
      <ReadoutValue label="H" value={candle.high} />
      <ReadoutValue label="L" value={candle.low} />
      <ReadoutValue label="C" value={candle.close} />
      <span
        className={cn(
          "tabular font-medium",
          rising ? "text-success-bright" : "text-danger-bright"
        )}
      >
        {change >= 0 ? "+" : ""}
        {formatPercent(change)}
      </span>
    </div>
  )
}

function ReadoutValue({ label, value }: { label: string; value: number }) {
  return (
    <span className="flex items-center gap-1">
      <span className="text-muted select-none">{label}</span>
      <span className="tabular font-medium">{formatCompact(value)}</span>
    </span>
  )
}
