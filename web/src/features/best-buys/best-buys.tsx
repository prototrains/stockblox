import { useSuspenseInfiniteQuery } from "@tanstack/react-query"

import { BEST_BUY_TIERS, type BestBuyTier } from "@shared/scores"
import {
  GameCardGridSkeleton,
  InfiniteGameCardGrid,
} from "@web/components/shared/game-grid"
import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { StatusPill, toneTextClass } from "@web/components/shared/tone"
import { Button } from "@web/components/ui/button"
import { SegmentedControl } from "@web/components/ui/segmented-control"
import { Skeleton } from "@web/components/ui/skeleton"
import {
  bestBuysQuery,
  type BestBuyCard,
} from "@web/features/best-buys/queries"
import {
  BUY_TIER_CONFIG,
  buyTierLabel,
  DEFAULT_BUY_TIER,
} from "@web/features/best-buys/tiers"
import { IndexedGamesLabel } from "@web/features/stats/indexed-games-label"
import {
  confidenceTone,
  INVESTMENT_RATING_LABELS,
  INVESTMENT_RATING_TONES,
} from "@web/lib/display"
import { formatScore, formatUsd } from "@web/lib/format"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

const BEST_BUYS_SCROLL_RESTORATION_ID = "best-buys-grid"

interface BestBuysProps {
  tier: BestBuyTier
  onTierChange: (tier: BestBuyTier) => void
}

function BuyRationale({ game }: { game: BestBuyCard }) {
  return (
    <div className="mt-2 border-t px-3.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <StatusPill
            size="xs"
            tone={INVESTMENT_RATING_TONES[game.investmentRating]}
            label={INVESTMENT_RATING_LABELS[game.investmentRating]}
          />
          <span
            className="tabular text-xs font-semibold"
            title="Acquisition score out of 10"
          >
            {formatScore(game.acquisitionScore)}
          </span>
        </div>
        <span
          className="tabular truncate text-xs font-semibold"
          title={`Est. ${formatUsd(game.estimatedMonthlyUsd)} a month`}
        >
          {formatUsd(game.priceRangeLow)} - {formatUsd(game.priceRangeHigh)}
        </span>
      </div>
      <div className="text-2xs mt-1 flex items-center justify-between gap-2">
        <span className="tabular text-muted font-medium">
          Growth {formatScore(game.growthScore)}
        </span>
        <span
          className={cn(
            "truncate font-medium",
            toneTextClass({ tone: confidenceTone(game.evidence) })
          )}
          title={`${game.observedDays} days of tracked history`}
        >
          {game.evidence} confidence
        </span>
      </div>
    </div>
  )
}

export function BestBuys({ tier, onTierChange }: BestBuysProps) {
  const list = useSuspenseInfiniteQuery(bestBuysQuery(tier))
  const picks = list.data.pages.flatMap((page) => page.items)

  const tierOptions = BEST_BUY_TIERS.map((entry) => {
    const { icon: TierIcon, tone } = BUY_TIER_CONFIG[entry]
    return {
      value: entry,
      label: buyTierLabel(entry),
      icon: (
        <TierIcon
          className={cn(
            "size-4 shrink-0",
            entry === tier && toneTextClass({ tone })
          )}
          aria-hidden
        />
      ),
    }
  })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageShell className="shrink-0 pb-0">
        <PageHeader
          title="Best Buys"
          description="Games with the history to back the score, grouped by what they should cost."
        >
          <IndexedGamesLabel />
        </PageHeader>

        <SegmentedControl
          className="mt-5"
          size="md"
          ariaLabel="Price range"
          options={tierOptions}
          value={tier}
          onValueChange={onTierChange}
        />

        <p className="text-muted mt-1.5 text-xs select-none">
          Rated Buy or better · ranked by score, weighted by data confidence
        </p>
      </PageShell>

      <PageShell className="flex min-h-0 flex-1 flex-col pt-3">
        {picks.length === 0 ? (
          <StateView
            icon={Icons.Target}
            title="No picks in this range"
            description="Nothing here has the score and the history to back it yet."
            action={
              tier === DEFAULT_BUY_TIER ? undefined : (
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Icons.Star aria-hidden />}
                  onClick={() => onTierChange(DEFAULT_BUY_TIER)}
                >
                  Show {buyTierLabel(DEFAULT_BUY_TIER)}
                </Button>
              )
            }
          />
        ) : (
          <InfiniteGameCardGrid
            scrollRestorationId={BEST_BUYS_SCROLL_RESTORATION_ID}
            games={picks}
            cardFooter={BuyRationale}
            hasNextPage={list.hasNextPage}
            isFetchingNextPage={list.isFetchingNextPage}
            fetchNextPage={() => {
              void list.fetchNextPage()
            }}
          />
        )}
      </PageShell>
    </div>
  )
}

export function BestBuysSkeleton() {
  return (
    <output className="flex h-full min-h-0 flex-col">
      <span className="sr-only">Loading best buys...</span>
      <PageShell className="shrink-0 pb-0">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="mt-5 h-9 w-72" />
      </PageShell>
      <PageShell className="min-h-0 flex-1 pt-3">
        <GameCardGridSkeleton />
      </PageShell>
    </output>
  )
}
