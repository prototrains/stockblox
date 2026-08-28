import { useSuspenseQuery } from "@tanstack/react-query"

import { dashboardStatsQuery } from "@web/features/stats/queries"
import { formatCompact } from "@web/lib/format"

export function IndexedGamesLabel() {
  const { data } = useSuspenseQuery(dashboardStatsQuery)

  return (
    <span className="text-muted hidden text-xs select-none sm:block">
      <span className="tabular text-foreground font-semibold">
        {formatCompact(data.indexed)}+
      </span>{" "}
      indexed
    </span>
  )
}
