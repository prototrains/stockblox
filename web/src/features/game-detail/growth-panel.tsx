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
            when: (data) => data.points.length < 2,
            view: (
              <ChartEmpty className="h-64">
                Not enough daily history yet. One snapshot is stored per day.
              </ChartEmpty>
            ),
          }}
        >
          {(data) => (
            <GrowthChart
              points={data.points}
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

interface GrowthChartProps {
  points: readonly DailySeriesPoint[]
  metric: GrowthMetric
  view: GrowthView
  range: DayRange
}

function GrowthChart({ points, metric, view, range }: GrowthChartProps) {
  const latestDayTs = points.at(-1)?.dayTs ?? 0
  const windowStart = latestDayTs - DAY_RANGE_DAYS[range] * DAY_MS
  const windowPoints = points.filter((point) => point.dayTs >= windowStart)
  const definitions = METRIC_DEFINITIONS[metric]
  const series: TimeSeriesEntry[] = definitions.map((definition) => ({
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
  const first = windowPoints[0]
  const last = windowPoints.at(-1)

  if (first === undefined || last === undefined || timestamps.length < 2) {
    return (
      <ChartEmpty className="h-64">
        No daily history in this range yet.
      </ChartEmpty>
    )
  }

  const coveredDays = Math.max(1, (last.dayTs - first.dayTs) / DAY_MS)
  const rows: SummaryRow[] = definitions.map((definition) => {
    const change = definition.read(last) - definition.read(first)
    return {
      label: definition.label,
      color: definition.color,
      value:
        view === "total"
          ? formatCompact(definition.read(last))
          : `${formatCompact(Math.round(change / coveredDays))}/day`,
      detail:
        view === "total"
          ? `${change >= 0 ? "+" : ""}${formatCompact(change)} in ${range}`
          : `average in ${range}`,
    }
  })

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
