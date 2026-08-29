import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { GameIcon } from "@web/components/shared/game-visuals"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import { creatorPortfolioQuery } from "@web/features/game-detail/queries"
import { formatCompact, formatScore, formatUsd } from "@web/lib/format"
import { cn } from "@web/lib/utils"

const STRONG_SCORE = 7

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted text-2xs font-semibold tracking-wider uppercase select-none">
        {label}
      </p>
      <p className="tabular mt-0.5 text-lg font-semibold">{value}</p>
    </div>
  )
}

export function PortfolioPanel({ universeId }: { universeId: number }) {
  const portfolio = useQuery(creatorPortfolioQuery(universeId))

  if (portfolio.isPending) {
    return (
      <Card className="gap-0 p-5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="mt-4 h-24 w-full" />
      </Card>
    )
  }
  const data = portfolio.data?.portfolio
  if (data === undefined || data === null) return null
  if (!Array.isArray(data.entries)) return null

  return (
    <Card className="gap-0 p-5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-lg font-semibold select-none">Studio portfolio</h2>
        <p className="text-muted text-sm">
          {data.creatorName} owns {data.gameCount} indexed games
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        <Total label="Combined CCU" value={formatCompact(data.totalPlaying)} />
        <Total
          label="Combined visits"
          value={formatCompact(data.totalVisits)}
        />
        <Total
          label="Combined monthly"
          value={formatUsd(data.totalEstimatedMonthlyUsd)}
        />
      </div>

      <div className="mt-4 flex flex-col gap-1 border-t pt-3">
        {data.entries.map((entry) => (
          <Link
            key={entry.universeId}
            to="/games/$universeId"
            params={{ universeId: entry.universeId }}
            className="hover:bg-surface -mx-2 flex items-center gap-3 rounded-md px-2 py-1.5"
          >
            <GameIcon
              name={entry.name}
              src={entry.iconUrl}
              className="text-2xs size-7 shrink-0 rounded-md"
            />
            <span className="min-w-0 flex-1 truncate text-sm">
              {entry.name}
            </span>
            <span className="tabular text-muted w-16 shrink-0 text-right text-xs">
              {formatCompact(entry.playing)}
            </span>
            <span className="tabular text-muted w-20 shrink-0 text-right text-xs">
              {formatUsd(entry.estimatedMonthlyUsd)}
            </span>
            <span
              className={cn(
                "tabular w-10 shrink-0 text-right text-xs font-medium",
                entry.acquisitionScore !== null &&
                  entry.acquisitionScore >= STRONG_SCORE
                  ? "text-success"
                  : "text-muted"
              )}
            >
              {formatScore(entry.acquisitionScore)}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  )
}
