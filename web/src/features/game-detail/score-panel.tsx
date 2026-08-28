import { useQuery } from "@tanstack/react-query"

import { QueryView } from "@web/components/shared/query-view"
import {
  StatusPill,
  toneFillClass,
  type Tone,
} from "@web/components/shared/tone"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import { gameScoreQuery } from "@web/features/game-detail/queries"
import {
  INVESTMENT_RATING_LABELS,
  INVESTMENT_RATING_TONES,
} from "@web/lib/display"
import { formatPercent, formatScore } from "@web/lib/format"
import { cn, type CssVarStyle } from "@web/lib/utils"

const MAX_AXIS_SCORE = 10

function axisTone(value: number): Tone {
  if (value >= 7) return "success"
  if (value >= 5) return "info"
  if (value >= 3) return "warning"
  return "danger"
}

function AxisRow({ label, value }: { label: string; value: number }) {
  const score = Number.isFinite(value) ? value : 0
  const barStyle: CssVarStyle = {
    "--axis-width": `${Math.min(100, Math.max(0, (score / MAX_AXIS_SCORE) * 100))}%`,
  }

  return (
    <div className="flex items-center gap-3">
      <span className="text-foreground/75 w-36 shrink-0 text-sm font-medium select-none">
        {label}
      </span>
      <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/8">
        <div
          style={barStyle}
          className={cn(
            "absolute inset-y-0 left-0 w-(--axis-width) rounded-full",
            toneFillClass({ tone: axisTone(score) })
          )}
        />
      </div>
      <span className="tabular w-9 shrink-0 text-right text-sm font-semibold">
        {formatScore(score)}
      </span>
    </div>
  )
}

export function AcquisitionScorePanel({ universeId }: { universeId: number }) {
  const score = useQuery(gameScoreQuery(universeId))

  return (
    <QueryView
      query={score}
      loading={<Skeleton className="h-72 w-full rounded-xl" />}
    >
      {(data) => (
        <Card className="gap-0 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold select-none">
              Acquisition score
            </h2>
            <StatusPill
              tone={INVESTMENT_RATING_TONES[data.investmentRating]}
              label={INVESTMENT_RATING_LABELS[data.investmentRating]}
            />
          </div>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="tabular text-5xl font-bold">
              {formatScore(data.acquisitionScore)}
            </span>
            <span className="text-foreground/55 text-sm select-none">
              / {MAX_AXIS_SCORE}
            </span>
            <span className="text-foreground/60 ml-auto text-xs font-medium select-none">
              Like ratio {formatPercent(data.likeRatio, 0)}
            </span>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <AxisRow label="Engagement" value={data.engagementScore} />
            <AxisRow label="Activity" value={data.activityScore} />
            <AxisRow label="Growth" value={data.growthScore} />
            <AxisRow label="Undervalued" value={data.undervaluedScore} />
            <AxisRow label="Monetization" value={data.monetizationScore} />
          </div>
        </Card>
      )}
    </QueryView>
  )
}
