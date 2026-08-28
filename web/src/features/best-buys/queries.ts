import type { Treaty } from "@elysiajs/eden"
import { infiniteQueryOptions } from "@tanstack/react-query"

import type { BestBuyTier } from "@shared/scores"
import {
  GAME_PAGE_SIZE,
  GAME_PAGE_STALE_TIME_MS,
} from "@web/features/games/queries"
import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

type BestBuysPage = Treaty.Data<(typeof client.api.games)["best-buys"]["get"]>

export type BestBuyCard = BestBuysPage["items"][number]

export function bestBuysQuery(tier: BestBuyTier) {
  return infiniteQueryOptions({
    queryKey: queryKeys.games.bestBuys(tier),
    initialPageParam: null as BestBuysPage["nextCursor"],
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        client.api.games["best-buys"].get({
          query:
            pageParam === null
              ? { tier, limit: GAME_PAGE_SIZE }
              : { tier, cursor: pageParam, limit: GAME_PAGE_SIZE },
          fetch: { signal },
        })
      ),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: GAME_PAGE_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  })
}
