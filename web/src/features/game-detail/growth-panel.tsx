import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { DAY_MS } from "@shared/time"
import { QueryView } from "@web/components/shared/query-view"
import { Card } from "@web/components/ui/card"
import { ChartEmpty } from "@web/components/ui/chart"
import type { TimePoint } from "@web/components/ui/chart-core"
import { SegmentedControl } from "@web/components/ui/segmented-control"
import { Skeleton } from "@web/components/ui/skeleton"
import {
  TimeSeriesChart,
  type TimeSeriesEntry,
} from "@web/components/ui/time-series-chart"
import {
  dailySeriesQuery,
  type DailySeriesPoint,
  type HourlyVisitsPoint,
} from "@web/features/game-detail/queries"
import {
  DAY_RANGE_DAYS,
  DAY_RANGE_OPTIONS,
  type DayRange,
} from "@web/features/game-detail/ranges"
import { formatCompact } from "@web/lib/format"

type GrowthMetric = "visits" | "favorites" | "votes"
type GrowthView = "total" | "daily"

const MAX_SNAPSHOT_GAP_DAYS = 3
const LINE_BREAK_MS = 2 * DAY_MS

interface MetricDefinition {
  label: string
  color: string
  read: (point: DailySeriesPoint) => number
}

const METRIC_DEFINITIONS: Record<GrowthMetric, readonly MetricDefinition[]> = {
  visits: [
    {
      label: "Visits",
      color: "var(--color-info)",
      read: (point) => point.visits,
    },
  ],
  favorites: [
    {
      label: "Favorites",
      color: "var(--color-warning)",
      read: (point) => point.favoritedCount,
    },
  ],
  votes: [
    {
      label: "Likes",
      color: "var(--color-success)",
      read: (point) => point.upVotes,
    },
    {
      label: "Dislikes",
      color: "var(--color-danger)",
      read: (point) => point.downVotes,
    },
  ],
}

const METRIC_OPTIONS: readonly { value: GrowthMetric; label: string }[] = [
  { value: "visits", label: "Visits" },
  { value: "favorites", label: "Favorites" },
  { value: "votes", label: "Votes" },
]

const VIEW_OPTIONS: readonly { value: GrowthView; label: string }[] = [
  { value: "total", label: "Total" },
  { value: "daily", label: "Per day" },
]

export function GrowthPanel({ universeId }: { universeId: number }) {
  const [metric, setMetric] = useState<GrowthMetric>("visits")
  const [view, setView] = useState<GrowthView>("total")
  const [range, setRange] = useState<DayRange>("30d")
  const series = useQuery(dailySeriesQuery(universeId))

  return (
    <Card className="gap-0 p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-lg font-semibold select-none">Growth</h2>
        <SegmentedControl
          ariaLabel="Growth metric"
          options={METRIC_OPTIONS}
          value={metric}
          onValueChange={setMetric}
        />
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <SegmentedControl
            ariaLabel="Growth view"
            options={VIEW_OPTIONS}
            value={view}
            onValueChange={setView}
          />
          <SegmentedControl
            ariaLabel="Growth range"
            options={DAY_RANGE_OPTIONS}
            value={range}
            onValueChange={setRange}
          />
        </div>
      </div>
      <div className="mt-4">
        <QueryView
          query={series}
          loading={<Skeleton className="h-64 w-full" />}
          empty={{
            when: (data) =>
              data.points.length < 2 && data.hourlyVisits.length < 2,
            view: (
              <ChartEmpty className="h-64">
                Not enough history yet. Visits are sampled hourly, everything
                else once a day.
              </ChartEmpty>
            ),
          }}
        >
          {(data) => (
            <GrowthChart
              points={data.points}
              hourlyVisits={data.hourlyVisits}
              metric={metric}
              view={view}
              range={range}
            />
          )}
        </QueryView>
      </div>
    </Card>
  )
}

function totalSeries(
  points: readonly DailySeriesPoint[],
  read: MetricDefinition["read"]
): TimePoint[] {
  return points.map((point) => ({ ts: point.dayTs, value: read(point) }))
}

function hourlyVisitsTotalSeries(
  points: readonly HourlyVisitsPoint[]
): TimePoint[] {
  return points.map((point) => ({ ts: point.hourTs, value: point.visits }))
}

function hourlyVisitsRateSeries(
  points: readonly HourlyVisitsPoint[]
): TimePoint[] {
  const series: TimePoint[] = []
  for (const [index, current] of points.entries()) {
    const previous = points[index - 1]
    if (previous === undefined) continue
    const gapDays = (current.hourTs - previous.hourTs) / DAY_MS
    if (gapDays <= 0 || gapDays > MAX_SNAPSHOT_GAP_DAYS) continue
    const delta = current.visits - previous.visits
    if (delta < 0) continue
    series.push({ ts: current.hourTs, value: delta / gapDays })
  }
  return series
}

function dailySeries(
  points: readonly DailySeriesPoint[],
  read: MetricDefinition["read"]
): TimePoint[] {
  const series: TimePoint[] = []
  for (const [index, current] of points.entries()) {
    const previous = points[index - 1]
    if (previous === undefined) continue
    const gapDays = (current.dayTs - previous.dayTs) / DAY_MS
    if (gapDays <= 0 || gapDays > MAX_SNAPSHOT_GAP_DAYS) continue
    series.push({
      ts: current.dayTs - DAY_MS,
      value: (read(current) - read(previous)) / gapDays,
    })
  }
  return series
}

interface SummaryRow {
  label: string
  color: string
  value: string
  detail: string
}

const MIN_COVERED_DAYS_HOURLY = 1 / 24

interface SummaryRowInput {
  label: string
  color: string
  from: number
  to: number
  coveredDays: number
  view: GrowthView
  range: DayRange
}

function summaryRowFor({
  label,
  color,
  from,
  to,
  coveredDays,
  view,
  range,
}: SummaryRowInput): SummaryRow {
  const change = to - from
  return {
    label,
    color,
    value:
      view === "total"
        ? formatCompact(to)
        : `${formatCompact(Math.round(change / coveredDays))}/day`,
    detail:
      view === "total"
        ? `${change >= 0 ? "+" : ""}${formatCompact(change)} in ${range}`
        : `average in ${range}`,
  }
}

interface GrowthChartProps {
  points: readonly DailySeriesPoint[]
  hourlyVisits: readonly HourlyVisitsPoint[]
  metric: GrowthMetric
  view: GrowthView
  range: DayRange
}

function GrowthChart({
  points,
  hourlyVisits,
  metric,
  view,
  range,
}: GrowthChartProps) {
  const useHourlyVisits = metric === "visits" && hourlyVisits.length >= 2
  const latestTs = useHourlyVisits
    ? (hourlyVisits.at(-1)?.hourTs ?? 0)
    : (points.at(-1)?.dayTs ?? 0)
  const windowStart = latestTs - DAY_RANGE_DAYS[range] * DAY_MS
  const windowPoints = points.filter((point) => point.dayTs >= windowStart)
  const windowHourly = hourlyVisits.filter(
    (point) => point.hourTs >= windowStart
  )
  const definitions = METRIC_DEFINITIONS[metric]
  const series: TimeSeriesEntry[] = useHourlyVisits
    ? [
        {
          label: "Visits",
          color: "var(--color-info)",
          points: (view === "total"
            ? hourlyVisitsTotalSeries(hourlyVisits)
            : hourlyVisitsRateSeries(hourlyVisits)
          ).filter((point) => point.ts >= windowStart),
        },
      ]
    : definitions.map((definition) => ({
        label: definition.label,
        color: definition.color,
        points: (view === "total"
          ? totalSeries(points, definition.read)
          : dailySeries(points, definition.read)
        ).filter((point) => point.ts >= windowStart),
      }))
  const timestamps = series.flatMap((entry) =>
    entry.points.map((point) => point.ts)
  )
  const hourlyFirst = windowHourly[0]
  const hourlyLast = windowHourly.at(-1)
  const first = windowPoints[0]
  const last = windowPoints.at(-1)
  const hasHourlyEdges = hourlyFirst !== undefined && hourlyLast !== undefined
  const hasDailyEdges = first !== undefined && last !== undefined

  if (
    timestamps.length < 2 ||
    (useHourlyVisits ? !hasHourlyEdges : !hasDailyEdges)
  ) {
    return (
      <ChartEmpty className="h-64">No history in this range yet.</ChartEmpty>
    )
  }

  const rows: SummaryRow[] = []
  if (
    useHourlyVisits &&
    hourlyFirst !== undefined &&
    hourlyLast !== undefined
  ) {
    const coveredDays = Math.max(
      MIN_COVERED_DAYS_HOURLY,
      (hourlyLast.hourTs - hourlyFirst.hourTs) / DAY_MS
    )
    rows.push(
      summaryRowFor({
        label: "Visits",
        color: "var(--color-info)",
        from: hourlyFirst.visits,
        to: hourlyLast.visits,
        coveredDays,
        view,
        range,
      })
    )
  } else if (first !== undefined && last !== undefined) {
    const coveredDays = Math.max(1, (last.dayTs - first.dayTs) / DAY_MS)
    for (const definition of definitions) {
      rows.push(
        summaryRowFor({
          label: definition.label,
          color: definition.color,
          from: definition.read(first),
          to: definition.read(last),
          coveredDays,
          view,
          range,
        })
      )
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        {rows.map((row) => (
          <p key={row.label} className="flex items-center gap-1.5 text-sm">
            <span
              aria-hidden
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ background: row.color }}
            />
            <span className="text-muted select-none">{row.label}</span>
            <span className="text-foreground tabular font-semibold">
              {row.value}
            </span>
            <span className="text-muted tabular text-xs">{row.detail}</span>
          </p>
        ))}
      </div>
      <TimeSeriesChart
        className="h-64 w-full"
        series={series}
        startMs={Math.min(...timestamps)}
        endMs={Math.max(...timestamps)}
        gapMs={LINE_BREAK_MS}
        zeroBased={view === "daily"}
        granularity="day"
        summary={rows
          .map((row) => `${row.label}: ${row.value}, ${row.detail}.`)
          .join(" ")}
      />
    </>
  )
}
