import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { ButtonLink } from "@web/components/ui/button"
import { ActiveOffers } from "@web/features/deals/active-offers"
import { DealBoard, DealBoardSkeleton } from "@web/features/deals/deal-board"
import { dealsQuery } from "@web/features/deals/queries"
import { offerListQuery } from "@web/features/offers/queries"
import { Icons } from "@web/lib/icons"

const PAGE_TITLE = "Deals"
const PAGE_DESCRIPTION =
  "Track each acquisition target from first contact to close."

export const Route = createFileRoute("/_authed/deals")({
  loader: async ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(offerListQuery())
    await queryClient.ensureQueryData(dealsQuery())
  },
  pendingComponent: DealsPending,
  component: DealsPage,
})

function DealsPage() {
  const { data } = useSuspenseQuery(dealsQuery())
  const entries = data.items

  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <ButtonLink
          size="sm"
          icon={<Icons.Plus aria-hidden />}
          render={<Link to="/offers/new" />}
        >
          Create offer
        </ButtonLink>
      </PageHeader>

      <div className="mt-6 flex flex-col gap-6">
        {entries.length === 0 ? (
          <StateView
            icon={Icons.Target}
            title="No deals in motion yet"
            description="Set an acquisition status on any game and it will show up here."
            action={
              <ButtonLink
                size="sm"
                icon={<Icons.Gamepad aria-hidden />}
                render={<Link to={HOME_ROUTE} />}
              >
                Browse games
              </ButtonLink>
            }
          />
        ) : (
          <DealBoard entries={entries} />
        )}

        <ActiveOffers />
      </div>
    </PageShell>
  )
}

function DealsPending() {
  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <div className="mt-6 flex flex-col gap-6">
        <DealBoardSkeleton />
      </div>
    </PageShell>
  )
}
