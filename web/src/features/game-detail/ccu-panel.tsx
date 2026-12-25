import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"
import { useState } from "react"

import { DAY_MS, HOUR_MS } from "@shared/time"
import { QueryView } from "@web/components/shared/query-view"
import { CandleChart } from "@web/components/ui/candle-chart"
import { Card } from "@web/components/ui/card"
import { ChartEmpty } from "@web/components/ui/chart"
import { SegmentedControl } from "@web/components/ui/segmented-control"
import { Skeleton } from "@web/components/ui/skeleton"
import { TimeSeriesChart } from "@web/components/ui/time-series-chart"
import {
  ccuCandlesQuery,
  ccuHistoryQuery,
  type CcuRange,
  type GameDetail,
} from "@web/features/game-detail/queries"
import {
  CCU_RANGES,
  CCU_RANGE_WINDOW_MS,
  DAY_RANGE_DAYS,
  DAY_RANGE_OPTIONS,
  type DayRange,
} from "@web/features/game-detail/ranges"
import { formatCompact } from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"

type CcuView = "area" | "candles"

const HOURLY_GAP_MS = 1.5 * HOUR_MS
const HOURLY_POINTS_FLOOR = 6

const CONDENSED_GAP_MS = {
  "24h": 12 * HOUR_MS,
  "7d": 12 * HOUR_MS,
  "30d": 2 * DAY_MS,
} satisfies Record<CcuRange, number>

const LIVE_WINDOW_MS = 2 * DAY_MS

function areaGapMs(range: CcuRange, pointCount: number): number {
  if (range === "24h" && pointCount > HOURLY_POINTS_FLOOR) return HOURLY_GAP_MS
  return CONDENSED_GAP_MS[range]
}

const CCU_VIEW_OPTIONS: readonly { value: CcuView; label: string }[] = [
  { value: "area", label: "Area" },
  { value: "candles", label: "Candles" },
]

const CCU_RANGE_OPTIONS = CCU_RANGES.map((range) => ({
  value: range,
  label: range,
  ariaLabel: `Show the last ${range}`,
}))

interface CcuPanelProps {
  game: GameDetail
  range: CcuRange
  onRangeChange: (range: CcuRange) => void
}

export function CcuPanel({ game, range, onRangeChange }: CcuPanelProps) {
  const [view, setView] = useState<CcuView>("area")
  const [candleRange, setCandleRange] = useState<DayRange>("30d")
  const now = useNow()
  const isCurrent = now - (game.lastRefreshedAt ?? 0) < LIVE_WINDOW_MS

  return (
    <Card className="gap-0 p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-lg font-semibold select-none">CCU</h2>
        <CcuHeadline
          label={isCurrent ? "Live" : "Last seen"}
          value={game.playing}
        />
        <CcuHeadline label="Peak" value={game.peakCcu} />
        {game.ccuStats.average !== null && (
          <CcuHeadline label="48h avg" value={game.ccuStats.average} />
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <SegmentedControl
            ariaLabel="CCU chart style"
            options={CCU_VIEW_OPTIONS}
            value={view}
            onValueChange={setView}
          />
          {view === "area" ? (
            <SegmentedControl
              ariaLabel="CCU range"
              options={CCU_RANGE_OPTIONS}
              value={range}
              onValueChange={onRangeChange}
            />
          ) : (
            <SegmentedControl
              ariaLabel="Candle range"
              options={DAY_RANGE_OPTIONS}
              value={candleRange}
              onValueChange={setCandleRange}
            />
          )}
        </div>
      </div>
      <div className="mt-4">
        {view === "area" ? (
          <CcuAreaSection universeId={game.universeId} range={range} />
        ) : (
          <CcuCandleSection
            universeId={game.universeId}
            days={DAY_RANGE_DAYS[candleRange]}
          />
        )}
      </div>
    </Card>
  )
}

function CcuHeadline({ label, value }: { label: string; value: number }) {
  return (
    <p className="text-muted text-sm">
      <span className="select-none">{label} </span>
      <span className="text-foreground tabular font-semibold">
        {formatCompact(value)}
      </span>
    </p>
  )
}

function CcuAreaSection({
  universeId,
  range,
}: {
  universeId: number
  range: CcuRange
}) {
  const history = useQuery(ccuHistoryQuery(universeId, range))

  return (
    <QueryView
      query={history}
      loading={<Skeleton className="h-75 w-full" />}
      empty={{
        when: (data) => data.points.length < 2,
        view: (
          <ChartEmpty className="h-75">
            Not enough CCU history. Games under about 20 players don't get a
            chart.
          </ChartEmpty>
        ),
      }}
    >
      {(data) => {
        const endMs = data.points.at(-1)?.ts ?? 0
        const startMs = endMs - CCU_RANGE_WINDOW_MS[range]
        const points = data.points
          .filter((point) => point.ts >= startMs)
          .map((point) => ({ ts: point.ts, value: point.ccu }))
        const values = points.map((point) => point.value)
        const total = values.reduce((sum, value) => sum + value, 0)
        const peak = values.length > 0 ? Math.max(...values) : 0
        const low = values.length > 0 ? Math.min(...values) : 0
        const average =
          values.length > 0 ? Math.round(total / values.length) : 0
        return (
          <TimeSeriesChart
            className="h-75 w-full"
            series={[
              { label: "Players", color: "var(--color-success)", points },
            ]}
            startMs={startMs}
            endMs={endMs}
            gapMs={areaGapMs(range, points.length)}
            zeroBased
            granularity="hour"
            summary={`Concurrent players over the last ${range}: peak ${formatCompact(peak)}, average ${formatCompact(average)}, low ${formatCompact(low)}.`}
          />
        )
      }}
    </QueryView>
  )
}

function CcuCandleSection({
  universeId,
  days,
}: {
  universeId: number
  days: number
}) {
  const candles = useQuery(ccuCandlesQuery(universeId))

  return (
    <QueryView
      query={candles}
      loading={<Skeleton className="h-75 w-full" />}
      empty={{
        when: (data) => data.candles.length < 2,
        view: (
          <ChartEmpty className="h-75">
            Not enough CCU history yet. Each candle is one day of CCU.
          </ChartEmpty>
        ),
      }}
    >
      {(data) => {
        const latestDayTs = data.candles.at(-1)?.dayTs ?? 0
        const cutoff = latestDayTs - days * DAY_MS
        const visible = data.candles.filter((candle) => candle.dayTs >= cutoff)
        if (visible.length < 2) {
          return (
            <ChartEmpty className="h-75">
              No CCU history in this range yet.
            </ChartEmpty>
          )
        }
        const firstHourly = visible.find(
          (candle) => candle.source === "hourly"
        )?.dayTs
        const hasDaily = visible.some((candle) => candle.source === "daily")
        const peak = Math.max(...visible.map((candle) => candle.high))
        const lastClose = visible.at(-1)?.close ?? 0
        return (
          <>
            <CandleChart
              className="h-75 w-full"
              candles={visible}
              summary={`Daily concurrent-player candles over the last ${days} days: peak ${formatCompact(peak)}, latest close ${formatCompact(lastClose)}.`}
            />
            {hasDaily && firstHourly !== undefined && (
              <p className="text-muted mt-2 text-xs">
                Days before {format(firstHourly, "MMM d")} have one reading
                each, so they show as a single mark.
              </p>
            )}
          </>
        )
      }}
    </QueryView>
  )
}
