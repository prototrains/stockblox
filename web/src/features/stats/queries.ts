import { queryOptions } from "@tanstack/react-query"

import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

const STATS_STALE_TIME_MS = 60 * 60_000

export const dashboardStatsQuery = queryOptions({
  queryKey: queryKeys.stats,
  queryFn: ({ signal }) =>
    unwrap(client.api.games.stats.get({ fetch: { signal } })),
  staleTime: STATS_STALE_TIME_MS,
})
