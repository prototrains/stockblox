import { createFileRoute } from "@tanstack/react-router"

import { BestBuys, BestBuysSkeleton } from "@web/features/best-buys/best-buys"
import { bestBuysQuery } from "@web/features/best-buys/queries"
import {
  stripBestBuysSearchDefaults,
  validateBestBuysSearch,
} from "@web/features/best-buys/tiers"
import { dashboardStatsQuery } from "@web/features/stats/queries"

export const Route = createFileRoute("/_authed/best-buys")({
  validateSearch: validateBestBuysSearch,
  search: { middlewares: [stripBestBuysSearchDefaults] },
  loaderDeps: ({ search }) => ({ tier: search.tier }),
  loader: async ({ context: { queryClient }, deps }) => {
    await Promise.all([
      queryClient.ensureQueryData(dashboardStatsQuery),
      queryClient.ensureInfiniteQueryData(bestBuysQuery(deps.tier)),
    ])
  },
  pendingComponent: BestBuysSkeleton,
  component: BestBuysPage,
})

function BestBuysPage() {
  const tier = Route.useSearch({ select: (search) => search.tier })
  const navigate = Route.useNavigate()

  return (
    <BestBuys
      tier={tier}
      onTierChange={(nextTier) => {
        void navigate({
          search: (previous) => ({ ...previous, tier: nextTier }),
          replace: true,
        })
      }}
    />
  )
}
