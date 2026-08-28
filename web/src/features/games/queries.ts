import type { Treaty } from "@elysiajs/eden"
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query"

import type { FilterSnapshot } from "@shared/filters"
import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

export const GAME_PAGE_SIZE = 24
export const GAME_PAGE_STALE_TIME_MS = 5 * 60_000

const GENRES_STALE_TIME_MS = 60 * 60_000

type LibraryGamePage = Treaty.Data<typeof client.api.me.watchlist.get>

type GamesListPage = Treaty.Data<typeof client.api.games.get>

export type GameCard = LibraryGamePage["items"][number]

export type GameListItem = GamesListPage["items"][number]

export function gamesListQuery(filters: FilterSnapshot) {
  return infiniteQueryOptions({
    queryKey: queryKeys.games.list(filters),
    initialPageParam: null as GamesListPage["nextCursor"],
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        client.api.games.get({
          query:
            pageParam === null
              ? { ...filters, limit: GAME_PAGE_SIZE }
              : { ...filters, cursor: pageParam, limit: GAME_PAGE_SIZE },
          fetch: { signal },
        })
      ),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: GAME_PAGE_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  })
}

export function genresQuery() {
  return queryOptions({
    queryKey: queryKeys.genres,
    queryFn: ({ signal }) =>
      unwrap(client.api.games.genres.get({ fetch: { signal } })),
    staleTime: GENRES_STALE_TIME_MS,
  })
}
