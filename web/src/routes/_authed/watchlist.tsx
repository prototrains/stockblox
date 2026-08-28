import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import {
  GameCardGrid,
  GameCardGridSkeleton,
} from "@web/components/shared/game-grid"
import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { StatStrip } from "@web/components/shared/stat-strip"
import { StateView } from "@web/components/shared/state-view"
import { ButtonLink } from "@web/components/ui/button"
import { libraryQuery, watchlistQuery } from "@web/features/library/queries"
import { formatCompact } from "@web/lib/format"
import { Icons } from "@web/lib/icons"

const PAGE_TITLE = "Watchlist"
const PAGE_DESCRIPTION = "Games you've bookmarked to revisit."

export const Route = createFileRoute("/_authed/watchlist")({
  loader: async ({ context: { queryClient } }) => {
    await Promise.all([
      queryClient.ensureQueryData(watchlistQuery()),
      queryClient.ensureQueryData(libraryQuery()),
    ])
  },
  pendingComponent: WatchlistPending,
  component: WatchlistPage,
})

function WatchlistPage() {
  const { data } = useSuspenseQuery(watchlistQuery())
  const games = data.items
  const playingTotal = games.reduce((total, game) => total + game.playing, 0)

  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        {games.length > 0 && (
          <StatStrip
            items={[
              { label: "Watching", value: String(games.length) },
              {
                label: "Live CCU",
                value: formatCompact(playingTotal),
                live: true,
              },
            ]}
          />
        )}
      </PageHeader>

      <div className="mt-6 flex flex-col">
        {games.length === 0 ? (
          <StateView
            icon={Icons.Bookmark}
            title="Nothing watched yet"
            description="Save games from the Games page to track their concurrency and acquisition signals here."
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

function WatchlistPending() {
  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <div className="mt-6 flex flex-col">
        <GameCardGridSkeleton />
      </div>
    </PageShell>
  )
}
