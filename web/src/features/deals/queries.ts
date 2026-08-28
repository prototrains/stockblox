import type { Treaty } from "@elysiajs/eden"
import { queryOptions } from "@tanstack/react-query"

import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

export type DealEntry = Treaty.Data<
  typeof client.api.me.deals.get
>["items"][number]

export function dealsQuery() {
  return queryOptions({
    queryKey: queryKeys.me.deals,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.deals.get({ fetch: { signal } })),
  })
}
