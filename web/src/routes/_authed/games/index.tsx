import { createFileRoute } from "@tanstack/react-router"

import { GamesBrowse, GamesBrowseSkeleton } from "@web/features/browse/browse"
import {
  gamesFilterSnapshot,
  restoreLastGamesSearch,
  stripGamesSearchDefaults,
  validateGamesSearch,
} from "@web/features/browse/filter-url"
import { gamesListQuery, genresQuery } from "@web/features/games/queries"

export const Route = createFileRoute("/_authed/games/")({
  validateSearch: validateGamesSearch,
  search: { middlewares: [restoreLastGamesSearch, stripGamesSearchDefaults] },
  loaderDeps: ({ search }) => search,
  loader: ({ context: { queryClient }, deps }) => {
    void queryClient.prefetchInfiniteQuery(
      gamesListQuery(gamesFilterSnapshot(deps))
    )
    void queryClient.prefetchQuery(genresQuery())
  },
  pendingComponent: GamesBrowseSkeleton,
  component: GamesPage,
})

function GamesPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <GamesBrowse
      search={search}
      onSearchChange={(next) => {
        void navigate({ search: next, replace: true })
      }}
    />
  )
}
