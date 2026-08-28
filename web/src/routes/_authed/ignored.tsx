import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import {
  GameCardGrid,
  GameCardGridSkeleton,
} from "@web/components/shared/game-grid"
import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { ButtonLink } from "@web/components/ui/button"
import { ignoredQuery, libraryQuery } from "@web/features/library/queries"
import { Icons } from "@web/lib/icons"

const PAGE_TITLE = "Ignored"
const PAGE_DESCRIPTION = "Games you've ignored. Open one to bring it back."

export const Route = createFileRoute("/_authed/ignored")({
  loader: async ({ context: { queryClient } }) => {
    await Promise.all([
      queryClient.ensureQueryData(ignoredQuery()),
      queryClient.ensureQueryData(libraryQuery()),
    ])
  },
  pendingComponent: IgnoredPending,
  component: IgnoredPage,
})

function IgnoredPage() {
  const { data } = useSuspenseQuery(ignoredQuery())
  const games = data.items

  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />

      <div className="mt-6 flex flex-col">
        {games.length === 0 ? (
          <StateView
            icon={Icons.EyeOff}
            title="Nothing ignored"
            description="Ignore games you are not interested in and they will collect here."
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
          <GameCardGrid games={games} />
        )}
      </div>
    </PageShell>
  )
}

function IgnoredPending() {
  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <div className="mt-6 flex flex-col">
        <GameCardGridSkeleton />
      </div>
    </PageShell>
  )
}
