import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

import { QueryView } from "@web/components/shared/query-view"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import { generationErrorMessage } from "@web/features/game-detail/insight-errors"
import {
  analysisQuery,
  useStartAnalysis,
  type AnalysisContent,
  type AnalysisPayload,
} from "@web/features/game-detail/queries"
import { ToneDot, toneTextClass, type Tone } from "@web/components/shared/tone"
import {
  INVESTMENT_RATING_TONES,
  normalizeInvestmentRating,
} from "@web/lib/display"
import { formatScore, formatUsd } from "@web/lib/format"
import { Icons, type IconComponent } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

function InsightSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Card className="gap-0 border p-4 shadow-none">
      <h3 className="text-muted mb-2 text-xs font-semibold select-none">
        {title}
      </h3>
      {children}
    </Card>
  )
}

function BulletList({ items, tone }: { items: readonly string[]; tone: Tone }) {
  return (
    <ul className="space-y-2 text-sm leading-relaxed">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2">
          <ToneDot tone={tone} className="mt-1.5 size-1" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function LabelledLine({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <p>
      <span className="text-muted">{label}</span> {children}
    </p>
  )
}

interface InsightCardProps {
  title: string
  items: readonly string[]
  tone: Tone
  icon: IconComponent
}

function InsightCard({ title, items, tone, icon: Icon }: InsightCardProps) {
  return (
    <Card className="gap-0 border p-4 shadow-none">
      <div
        className={cn(
          "mb-3 flex items-center gap-2 text-xs font-semibold",
          toneTextClass({ tone })
        )}
      >
        <Icon className="size-4" aria-hidden />
        {title}
      </div>
      {items.length === 0 ? (
        <p className="text-muted text-xs select-none">None listed</p>
      ) : (
        <BulletList items={items} tone={tone} />
      )}
    </Card>
  )
}

function AnalysisView({ content }: { content: AnalysisContent }) {
  const platformContext = content.platformContext
  const webInsights = content.webInsights
  const hasPlatformContext =
    platformContext.discoveryAndPolicy !== null ||
    platformContext.genreOutlook !== null ||
    platformContext.acquisitionImplication !== null
  const hasWebInsights =
    webInsights.gameConcept !== null ||
    webInsights.socialBuzz !== null ||
    webInsights.longevitySignal !== null ||
    webInsights.statsVsNarrative !== null
  const ratingTone =
    INVESTMENT_RATING_TONES[normalizeInvestmentRating(content.investmentRating)]

  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-2xl font-bold tracking-tight select-none",
              toneTextClass({ tone: ratingTone })
            )}
          >
            {content.investmentRating}
          </p>
          <p className="text-muted mt-2 text-sm leading-relaxed">
            {content.executiveSummary}
          </p>
        </div>
        <div className="shrink-0 rounded-xl border bg-white/3 px-5 py-4 text-center">
          <p className="tabular text-3xl font-bold">
            {formatScore(content.acquisitionAttractivenessScore)}
          </p>
          <p className="text-muted mt-1 text-xs font-semibold select-none">
            Attractiveness
          </p>
        </div>
      </div>

      {hasPlatformContext && (
        <InsightSection title="Platform trends">
          <div className="space-y-2 text-sm leading-relaxed">
            {platformContext.discoveryAndPolicy !== null && (
              <LabelledLine label="Discovery & policy:">
                {platformContext.discoveryAndPolicy}
              </LabelledLine>
            )}
            {platformContext.genreOutlook !== null && (
              <LabelledLine label="Genre outlook:">
                {platformContext.genreOutlook}
              </LabelledLine>
            )}
            {platformContext.acquisitionImplication !== null && (
              <LabelledLine label="For buyers:">
                {platformContext.acquisitionImplication}
              </LabelledLine>
            )}
          </div>
        </InsightSection>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <InsightCard
          title="Strengths"
          items={content.strengths}
          tone="success"
          icon={Icons.Check}
        />
        <InsightCard
          title="Weaknesses"
          items={content.weaknesses}
          tone="warning"
          icon={Icons.Alert}
        />
        <InsightCard
          title="Risks"
          items={content.risks}
          tone="danger"
          icon={Icons.Alert}
        />
      </div>

      {content.audienceAndCommunity !== null && (
        <InsightSection title="Audience & community">
          <p className="text-sm leading-relaxed">
            {content.audienceAndCommunity}
          </p>
        </InsightSection>
      )}

      {hasWebInsights && (
        <InsightSection title="Market context">
          <div className="space-y-2 text-sm leading-relaxed">
            {webInsights.gameConcept !== null && (
              <p>{webInsights.gameConcept}</p>
            )}
            {webInsights.socialBuzz !== null && (
              <LabelledLine label="Buzz:">
                {webInsights.socialBuzz}
              </LabelledLine>
            )}
            {webInsights.longevitySignal !== null && (
              <LabelledLine label="Longevity:">
                {webInsights.longevitySignal}
              </LabelledLine>
            )}
            {webInsights.statsVsNarrative !== null && (
              <p className="text-muted text-xs">
                {webInsights.statsVsNarrative}
              </p>
            )}
          </div>
        </InsightSection>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <InsightSection title="Monetization">
          <p className="text-sm">
            {formatUsd(content.monetizationAnalysis.currentEstimateUsdMonthly)}
            /mo est. · {content.monetizationAnalysis.optimizationPotential}{" "}
            upside
          </p>
          {content.monetizationAnalysis.keyStrategies.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {content.monetizationAnalysis.keyStrategies.map(
                (strategy, index) => (
                  <li key={index} className="text-muted">
                    - {strategy}
                  </li>
                )
              )}
            </ul>
          )}
        </InsightSection>
        <InsightSection title="Growth">
          <p className="text-sm">
            {content.growthAnalysis.trajectory} · saturation{" "}
            {content.growthAnalysis.saturationRisk} · virality{" "}
            {content.growthAnalysis.viralityPotential}
          </p>
          <p className="text-muted mt-2 text-xs">
            {content.growthAnalysis.competitivePosition}
          </p>
        </InsightSection>
      </div>

      <InsightSection title="Acquisition valuation">
        <p className="tabular text-warning-bright text-2xl font-bold">
          {formatUsd(content.acquisitionValuation.priceRangeLowUsd)} -{" "}
          {formatUsd(content.acquisitionValuation.priceRangeHighUsd)}
        </p>
        <p className="text-muted mt-2 text-sm">
          {content.acquisitionValuation.valuationBasis}
        </p>
      </InsightSection>

      {content.keyQuestionsForSeller.length > 0 && (
        <InsightSection title="Questions for the seller">
          <BulletList items={content.keyQuestionsForSeller} tone="neutral" />
        </InsightSection>
      )}

      {content.verdict !== null && (
        <p className="rounded-lg border bg-white/3 p-3 text-sm font-medium">
          {content.verdict}
        </p>
      )}

      {content.acquisitionValuation.postAcquisitionSteps.length > 0 && (
        <Card className="gap-0 border p-4 shadow-none">
          <h3 className="text-sm font-semibold select-none">
            Steps after acquisition
          </h3>
          <p className="text-muted mt-1 text-xs select-none">
            Concrete playbook tied to this game's metrics, risks, and genre.
            Regenerate the report to refresh these steps.
          </p>
          <ol className="mt-4 space-y-3">
            {content.acquisitionValuation.postAcquisitionSteps.map(
              (step, index) => (
                <li
                  key={index}
                  className="rounded-lg border bg-white/3 px-4 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-foreground rounded-md bg-white/8 px-2 py-0.5 text-xs font-semibold">
                      {step.phase}
                    </span>
                    <span className="text-muted text-xs font-medium">
                      {step.timeframe}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed font-medium">
                    {step.action}
                  </p>
                  {step.rationale !== null && (
                    <p className="text-muted mt-1.5 text-xs leading-relaxed">
                      Why: {step.rationale}
                    </p>
                  )}
                </li>
              )
            )}
          </ol>
        </Card>
      )}
    </div>
  )
}

function AnalysisPanelBody({
  universeId,
  payload,
}: {
  universeId: number
  payload: AnalysisPayload
}) {
  const start = useStartAnalysis(universeId)
  const content: AnalysisContent | null =
    "content" in payload ? payload.content : null
  const isStale = payload.status === "stale"
  const hasReport = content !== null || isStale
  const startError = generationErrorMessage(start.error, "analysis")

  return (
    <Card className="gap-0 p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold select-none">
          Acquisition analysis
        </h2>
        <Button
          size="sm"
          onClick={() =>
            start.mutate({
              force: payload.status === "ready" || isStale,
            })
          }
          loading={start.isPending || payload.status === "generating"}
          icon={<Icons.ChartDots aria-hidden />}
        >
          {hasReport ? "Regenerate" : "Generate"}
        </Button>
      </div>

      {startError !== null && (
        <p className="text-danger-bright mt-3 text-xs">{startError}</p>
      )}

      {content !== null && <AnalysisView content={content} />}

      {isStale && (
        <p className="text-muted mt-4 text-sm select-none">
          This report was produced by an older format. Regenerate to refresh it.
        </p>
      )}

      {!hasReport && (
        <p className="text-muted mt-4 text-sm select-none">
          {payload.status === "error"
            ? `Last attempt failed: ${payload.message}`
            : "Click Generate to produce an acquisition analysis."}
        </p>
      )}
    </Card>
  )
}

export function AiAnalysisPanel({ universeId }: { universeId: number }) {
  const analysis = useQuery(analysisQuery(universeId))

  return (
    <QueryView
      query={analysis}
      loading={<Skeleton className="h-48 w-full rounded-xl" />}
    >
      {(payload) => (
        <AnalysisPanelBody universeId={universeId} payload={payload} />
      )}
    </QueryView>
  )
}
