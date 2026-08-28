import { useQuery } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"

import type { RetentionMethod, ValuationTier } from "@shared/scores"
import { QueryView } from "@web/components/shared/query-view"
import { StatBlock } from "@web/components/shared/stat-block"
import { StatusPill } from "@web/components/shared/tone"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { SegmentedControl } from "@web/components/ui/segmented-control"
import { Skeleton } from "@web/components/ui/skeleton"
import { generationErrorMessage } from "@web/features/game-detail/insight-errors"
import {
  gameScoreQuery,
  revenueQuery,
  useStartRevenue,
  type GameScore,
  type RevenueContent,
} from "@web/features/game-detail/queries"
import { confidenceTone } from "@web/lib/display"
import {
  formatCompact,
  formatCount,
  formatUsd,
  MISSING_VALUE,
} from "@web/lib/format"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

type CcuTrendDirection = GameScore["ccuTrendDirection"]

type AnalyticsMode = "baseline" | "ai"

const TIER_LABELS = {
  typical: "Typical",
  established_hit: "Established hit",
  legacy_franchise: "Legacy franchise",
} satisfies Record<ValuationTier, string>

const CCU_TREND_LABELS = {
  surging: "Surging",
  rising: "Rising",
  flat: "Flat",
  declining: "Declining",
  collapsing: "Collapsing",
  unknown: MISSING_VALUE,
} satisfies Record<CcuTrendDirection, string>

const RETENTION_METHOD_LABELS = {
  badgeCurve: "fitted from badge cohort curves",
  newPlayerMix: "inferred from the new-to-returning player mix",
  signals: "modeled from engagement signals",
} satisfies Record<RetentionMethod, string>

const MODE_OPTIONS: readonly {
  value: AnalyticsMode
  label: string
  icon?: ReactNode
}[] = [
  { value: "baseline", label: "Baseline" },
  {
    value: "ai",
    label: "AI Enhanced",
    icon: <Icons.Sparkles aria-hidden />,
  },
]

function ConfidencePill({
  confidence,
  reason,
}: {
  confidence: string
  reason?: string | undefined
}) {
  return (
    <StatusPill
      tone={confidenceTone(confidence)}
      label={`${confidence} confidence`}
      title={reason}
      className="-my-0.5"
    />
  )
}

export function EstimatedAnalyticsPanel({
  universeId,
}: {
  universeId: number
}) {
  const score = useQuery(gameScoreQuery(universeId))

  return (
    <QueryView
      query={score}
      loading={<Skeleton className="h-48 w-full rounded-xl" />}
    >
      {(data) => <AnalyticsBody universeId={universeId} score={data} />}
    </QueryView>
  )
}

function AnalyticsBody({
  universeId,
  score,
}: {
  universeId: number
  score: GameScore
}) {
  const revenue = useQuery(revenueQuery(universeId))
  const startRevenue = useStartRevenue(universeId)
  const [selectedMode, setSelectedMode] = useState<AnalyticsMode | null>(null)

  const payload = revenue.data
  const aiRevenue: RevenueContent | null =
    payload !== undefined && "content" in payload ? payload.content : null
  const mode: AnalyticsMode =
    selectedMode ?? (aiRevenue === null ? "baseline" : "ai")
  const shownRevenue = mode === "ai" ? aiRevenue : null
  const displayMonthly =
    shownRevenue?.estimatedMonthlyUsd ?? score.estimatedMonthlyUsd
  const revenueInFlight =
    startRevenue.isPending || payload?.status === "generating"
  const startError = generationErrorMessage(startRevenue.error, "estimate")
  const payloadError = payload?.status === "error" ? payload.message : null

  return (
    <Card
      className={cn(
        "relative isolate gap-0 p-5 transition-colors",
        shownRevenue !== null && "border-blue-500/30"
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-blue-500/10 via-blue-500/5 to-transparent opacity-0 transition-opacity",
          shownRevenue !== null && "opacity-100"
        )}
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-semibold select-none">
          Estimated analytics
        </h2>
        {aiRevenue === null ? (
          <Button
            size="sm"
            loading={revenueInFlight}
            onClick={() => startRevenue.mutate({ force: false })}
            icon={<Icons.Sparkles aria-hidden />}
          >
            AI Enhance
          </Button>
        ) : (
          <div className="flex items-center gap-1.5">
            <SegmentedControl
              ariaLabel="Estimate mode"
              value={mode}
              onValueChange={setSelectedMode}
              options={MODE_OPTIONS}
            />
            <Button
              size="xs"
              iconOnly
              variant="ghost"
              aria-label="Regenerate AI estimate"
              loading={revenueInFlight}
              onClick={() => startRevenue.mutate({ force: true })}
            >
              <Icons.Refresh aria-hidden />
            </Button>
          </div>
        )}
      </div>

      {startError !== null && (
        <p className="text-danger-bright mt-3 text-xs">{startError}</p>
      )}

      {startError === null && payloadError !== null && (
        <p className="text-danger-bright mt-3 text-xs">
          Last attempt failed: {payloadError}
        </p>
      )}

      {payload?.status === "stale" && (
        <p className="text-muted mt-3 text-xs select-none">
          This estimate was produced by an older format. Run AI Enhance again to
          refresh it.
        </p>
      )}

      <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div>
          <p className="text-muted text-xs font-semibold select-none">
            Acquisition price range estimate
          </p>
          <p className="tabular mt-1 text-3xl font-bold tracking-tight">
            {formatUsd(Math.round(displayMonthly * score.valuationMonthsLow))} -{" "}
            {formatUsd(Math.round(displayMonthly * score.valuationMonthsHigh))}
          </p>
          <p className="text-muted mt-1 text-xs select-none">
            {score.valuationMonthsLow}-{score.valuationMonthsHigh} months of the
            monthly estimate ({TIER_LABELS[score.valuationTier]} tier)
          </p>
        </div>
        {shownRevenue === null ? (
          <div>
            <p className="text-muted text-xs font-semibold select-none">
              Monthly revenue estimate
            </p>
            <p className="tabular mt-1 text-3xl font-bold tracking-tight">
              {formatUsd(score.estimatedMonthlyUsd)}
            </p>
            <p className="text-muted mt-1 text-xs select-none">
              Computed from CCU, DAU and visit history
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2">
              <p className="text-muted text-xs font-semibold select-none">
                Monthly revenue estimate
              </p>
              <ConfidencePill
                confidence={shownRevenue.confidence}
                reason={shownRevenue.confidenceReason ?? undefined}
              />
            </div>
            <p className="tabular mt-1 text-3xl font-bold tracking-tight">
              {formatUsd(shownRevenue.estimatedMonthlyUsd)}
            </p>
            <p className="text-muted mt-1 text-xs">
              {formatUsd(shownRevenue.estimateLowUsd)} -{" "}
              {formatUsd(shownRevenue.estimateHighUsd)} likely range
            </p>
          </div>
        )}
      </div>

      {shownRevenue !== null && <AiRevenueNotes content={shownRevenue} />}

      <div className="mt-6">
        <p className="mb-3 text-sm font-semibold select-none">
          Live stat estimates
        </p>
        <LiveStats score={score} />
      </div>
    </Card>
  )
}

function AiRevenueNotes({ content }: { content: RevenueContent }) {
  const hasNotes =
    content.monetizationSummary !== null ||
    content.gamepassSummary !== null ||
    content.assumptions.length > 0
  if (!hasNotes) return null

  return (
    <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {content.monetizationSummary !== null && (
        <div>
          <p className="text-muted text-xs font-semibold select-none">
            Monetization
          </p>
          <p className="mt-1 text-sm leading-relaxed">
            {content.monetizationSummary}
          </p>
        </div>
      )}
      {content.gamepassSummary !== null && (
        <div>
          <p className="text-muted text-xs font-semibold select-none">
            Gamepasses
          </p>
          <p className="mt-1 text-sm leading-relaxed">
            {content.gamepassSummary}
          </p>
        </div>
      )}
      {content.assumptions.length > 0 && (
        <div className="sm:col-span-2">
          <p className="text-muted text-xs font-semibold select-none">
            Assumptions
          </p>
          <ul className="mt-1 space-y-1 text-sm leading-relaxed">
            {content.assumptions.map((assumption, index) => (
              <li key={index} className="text-muted">
                - {assumption}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function LiveStat({
  label,
  labelEnd,
  value,
  detail,
}: {
  label: string
  labelEnd?: ReactNode
  value: string
  detail: string
}) {
  return (
    <StatBlock
      size="md"
      surface="muted"
      className="rounded-lg p-3 sm:max-lg:odd:last:col-span-2 lg:col-span-2 lg:nth-[3n+1]:last:col-span-6 lg:nth-[3n+2]:last:col-span-3 lg:nth-[3n+1]:nth-last-2:col-span-3"
      label={label}
      labelEnd={labelEnd}
      value={value}
      detail={detail}
    />
  )
}

function signed(value: number): string {
  return value >= 0 ? `+${value}` : String(value)
}

function LiveStats({ score }: { score: GameScore }) {
  const inferred = score.inferredAnalytics
  const hasDailyPeak = score.ccuDaysObserved > 0 && score.medianDailyPeakCcu > 0

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <LiveStat
          label="Daily active users"
          labelEnd={
            inferred.dau === null ? undefined : (
              <ConfidencePill confidence={inferred.dau.confidence} />
            )
          }
          value={
            inferred.dau === null
              ? MISSING_VALUE
              : formatCompact(inferred.dau.estimate)
          }
          detail={
            inferred.dau === null
              ? "Not enough history yet"
              : `${formatCompact(inferred.dau.low)} - ${formatCompact(inferred.dau.high)} range`
          }
        />
        {inferred.retention !== null && (
          <LiveStat
            label="Retention"
            value={`D1 ${inferred.retention.d1Pct}% · D7 ${inferred.retention.d7Pct}% · D30 ${inferred.retention.d30Pct}%`}
            detail={`${inferred.retention.confidence} confidence, ${RETENTION_METHOD_LABELS[inferred.retention.method]}. Genre benchmark ${inferred.retention.benchmarkD1Pct}% / ${inferred.retention.benchmarkD7Pct}% / ${inferred.retention.benchmarkD30Pct}%`}
          />
        )}
        {inferred.newPlayersPerDay !== null && (
          <LiveStat
            label="New players per day"
            value={formatCompact(inferred.newPlayersPerDay)}
            detail={`From badge award statistics over ${formatCount(inferred.badgeSampleDays, "day")}`}
          />
        )}
        <LiveStat
          label="Session length"
          value={
            score.estimatedSessionMinutes > 0
              ? `${score.estimatedSessionMinutes} min avg`
              : MISSING_VALUE
          }
          detail="Estimated from CCU and visits history"
        />
        <LiveStat
          label="CCU trend"
          value={CCU_TREND_LABELS[score.ccuTrendDirection]}
          detail={
            score.ccuTrendChangePct === null
              ? "Not enough CCU history yet"
              : `Last 7 days ${signed(score.ccuTrendChangePct)}% vs the prior 4 weeks`
          }
        />
        <LiveStat
          label="Daily peak CCU (median)"
          value={
            hasDailyPeak
              ? formatCompact(score.medianDailyPeakCcu)
              : MISSING_VALUE
          }
          detail={
            hasDailyPeak
              ? `Floor ${formatCompact(score.floorDailyPeakCcu)}, peak ${formatCompact(score.peakCcuInWindow)} over ${score.ccuDaysObserved} days`
              : "Not enough CCU history yet"
          }
        />
        <LiveStat
          label="Visits per day"
          value={
            score.visitsPerDay30d === null
              ? MISSING_VALUE
              : formatCompact(score.visitsPerDay30d)
          }
          detail={
            score.visitsGrowthPct === null
              ? "From daily visit snapshots"
              : `${signed(score.visitsGrowthPct)}% last 7 days vs the 30-day average`
          }
        />
      </div>
      {inferred.farmSuspected && (
        <p className="text-muted mt-2 text-xs">
          Badge signals excluded: the badge catalog looks like a badge farm, so
          badge-based traffic is not trusted here.
        </p>
      )}
    </>
  )
}
