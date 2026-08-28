import { format } from "date-fns"

import { DAY_MS, HOUR_MS } from "@shared/time"

export interface ChartScale {
  min: number
  max: number
  step: number
  ticks: number[]
}

export interface ChartPlot {
  width: number
  height: number
  left: number
  top: number
  innerWidth: number
  innerHeight: number
  baseline: number
  startMs: number
  endMs: number
  scale: ChartScale
  scaleX: (timestamp: number) => number
  scaleY: (value: number) => number
  valueAt: (positionY: number) => number
}

export interface TimePoint {
  ts: number
  value: number
}

export interface PlottedPoint extends TimePoint {
  positionX: number
  positionY: number
}

const CHART_PADDING = { top: 14, right: 56, bottom: 26, left: 10 }

const AXIS_UNITS = [
  { threshold: 1e9, suffix: "B" },
  { threshold: 1e6, suffix: "M" },
  { threshold: 1e3, suffix: "K" },
] as const

const MAX_TIME_STEP_MS = 90 * DAY_MS

const TIME_STEPS_MS = [
  HOUR_MS,
  2 * HOUR_MS,
  3 * HOUR_MS,
  6 * HOUR_MS,
  12 * HOUR_MS,
  DAY_MS,
  2 * DAY_MS,
  7 * DAY_MS,
  14 * DAY_MS,
  30 * DAY_MS,
  MAX_TIME_STEP_MS,
]

const MAX_AXIS_DECIMALS = 4

function niceStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(rough))
  const normalized = rough / power
  if (normalized <= 1) return power
  if (normalized <= 2) return 2 * power
  if (normalized <= 5) return 5 * power
  return 10 * power
}

export function niceScale(
  minValue: number,
  maxValue: number,
  stepCount: number
): ChartScale {
  const span = maxValue - minValue
  const safeSpan = span > 0 ? span : Math.max(1, Math.abs(maxValue))
  const step = niceStep(safeSpan / stepCount)
  const min = Math.floor(minValue / step) * step
  const max = Math.max(min + step, Math.ceil(maxValue / step) * step)
  const count = Math.round((max - min) / step)
  return {
    min,
    max,
    step,
    ticks: Array.from(
      { length: count + 1 },
      (_unused, index) => min + step * index
    ),
  }
}

interface ChartPlotInput {
  width: number
  height: number
  startMs: number
  endMs: number
  scale: ChartScale
}

export function chartPlot({
  width,
  height,
  startMs,
  endMs,
  scale,
}: ChartPlotInput): ChartPlot {
  const innerWidth = Math.max(
    0,
    width - CHART_PADDING.left - CHART_PADDING.right
  )
  const innerHeight = Math.max(
    0,
    height - CHART_PADDING.top - CHART_PADDING.bottom
  )
  const timeSpan = Math.max(1, endMs - startMs)
  const valueSpan = Math.max(1, scale.max - scale.min)
  return {
    width,
    height,
    left: CHART_PADDING.left,
    top: CHART_PADDING.top,
    innerWidth,
    innerHeight,
    baseline: CHART_PADDING.top + innerHeight,
    startMs,
    endMs,
    scale,
    scaleX: (timestamp) =>
      CHART_PADDING.left + ((timestamp - startMs) / timeSpan) * innerWidth,
    scaleY: (value) =>
      CHART_PADDING.top + (1 - (value - scale.min) / valueSpan) * innerHeight,
    valueAt: (positionY) =>
      scale.min +
      (1 - (positionY - CHART_PADDING.top) / Math.max(1, innerHeight)) *
        valueSpan,
  }
}

export function axisFormatter(scale: ChartScale): (value: number) => string {
  const magnitude = Math.max(Math.abs(scale.min), Math.abs(scale.max))
  const unit = AXIS_UNITS.find((entry) => magnitude >= entry.threshold)
  if (unit === undefined) {
    const decimals = scale.step >= 1 ? 0 : 2
    return (value) => value.toFixed(decimals)
  }
  const decimals = Math.min(
    MAX_AXIS_DECIMALS,
    Math.max(0, Math.ceil(Math.log10(unit.threshold / scale.step)))
  )
  return (value) =>
    value === 0
      ? "0"
      : `${(value / unit.threshold).toFixed(decimals)}${unit.suffix}`
}

export function timeTicks(
  startMs: number,
  endMs: number,
  tickCount: number
): number[] {
  const rough = (endMs - startMs) / Math.max(1, tickCount)
  const step =
    TIME_STEPS_MS.find((candidate) => candidate >= rough) ?? MAX_TIME_STEP_MS
  const cursor = new Date(endMs)
  const ticks: number[] = []
  if (step >= DAY_MS) {
    cursor.setHours(0, 0, 0, 0)
    const stepDays = Math.round(step / DAY_MS)
    while (cursor.getTime() >= startMs) {
      ticks.push(cursor.getTime())
      cursor.setDate(cursor.getDate() - stepDays)
    }
  } else {
    const stepHours = Math.round(step / HOUR_MS)
    cursor.setMinutes(0, 0, 0)
    cursor.setHours(Math.floor(cursor.getHours() / stepHours) * stepHours)
    while (cursor.getTime() >= startMs) {
      ticks.push(cursor.getTime())
      cursor.setHours(cursor.getHours() - stepHours)
    }
  }
  return ticks.toReversed()
}

export function axisTimeLabel(timestamp: number, spanMs: number): string {
  if (spanMs <= 2 * DAY_MS) return format(timestamp, "h a")
  if (spanMs <= 120 * DAY_MS) return format(timestamp, "MMM d")
  return format(timestamp, "MMM yyyy")
}

export function pointTimeLabel(
  timestamp: number,
  granularity: "hour" | "day"
): string {
  return granularity === "hour"
    ? format(timestamp, "MMM d, h a")
    : format(timestamp, "MMM d, yyyy")
}

export function plotPoints(
  points: readonly TimePoint[],
  plot: ChartPlot
): PlottedPoint[] {
  return points.map((point) => ({
    ...point,
    positionX: plot.scaleX(point.ts),
    positionY: plot.scaleY(point.value),
  }))
}

export function splitSegments(
  points: readonly PlottedPoint[],
  maxGapMs: number
): PlottedPoint[][] {
  const segments: PlottedPoint[][] = []
  let current: PlottedPoint[] = []
  for (const point of points) {
    const previous = current.at(-1)
    if (previous !== undefined && point.ts - previous.ts > maxGapMs) {
      segments.push(current)
      current = []
    }
    current.push(point)
  }
  if (current.length > 0) segments.push(current)
  return segments
}

export function linePath(segment: readonly PlottedPoint[]): string {
  return segment
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${point.positionX.toFixed(1)} ${point.positionY.toFixed(1)}`
    )
    .join(" ")
}

export function areaPath(
  segment: readonly PlottedPoint[],
  baseline: number
): string {
  const first = segment[0]
  const last = segment.at(-1)
  if (first === undefined || last === undefined) return ""
  return (
    `${linePath(segment)} L${last.positionX.toFixed(1)} ${baseline.toFixed(1)}` +
    ` L${first.positionX.toFixed(1)} ${baseline.toFixed(1)} Z`
  )
}

export function nearestByX<Entry extends { positionX: number }>(
  entries: readonly Entry[],
  pointerX: number
): Entry | null {
  let nearest: Entry | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const entry of entries) {
    const distance = Math.abs(entry.positionX - pointerX)
    if (distance < bestDistance) {
      bestDistance = distance
      nearest = entry
    }
  }
  return nearest
}
