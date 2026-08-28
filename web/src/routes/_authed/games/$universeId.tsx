import {
  createFileRoute,
  type ErrorComponentProps,
} from "@tanstack/react-router"

import { ROBLOX_AGGREGATE_UNIVERSE_ID } from "@shared/games"
import { HOME_ROUTE } from "@web/app/home-route"
import { BackLink } from "@web/components/shared/page-breadcrumb"
import { RouteError } from "@web/components/shell/route-error"
import { GameDetailView } from "@web/features/game-detail/detail"
import {
  ccuHistoryQuery,
  dailySeriesQuery,
  gameDetailQuery,
  historicalSnapshotQuery,
  snapshotDaysQuery,
  type CcuRange,
} from "@web/features/game-detail/queries"
import { RobloxDetailView } from "@web/features/game-detail/roblox-detail"
import {
  stripGameDetailSearchDefaults,
  validateGameDetailSearch,
} from "@web/features/game-detail/search"
import {
  GameDetailSkeleton,
  NotIndexedView,
} from "@web/features/game-detail/states"
import { ApiError } from "@web/lib/api/errors"

export const Route = createFileRoute("/_authed/games/$universeId")({
  params: {
    parse: (rawParams) => {
      const universeId = Number(rawParams.universeId)
      return Number.isInteger(universeId) && universeId >= 0
        ? { universeId }
        : false
    },
    stringify: ({ universeId }) => ({ universeId: String(universeId) }),
  },
  validateSearch: validateGameDetailSearch,
  search: { middlewares: [stripGameDetailSearchDefaults] },
  loaderDeps: ({ search }) => ({ range: search.range, at: search.at }),
  loader: async ({ context: { queryClient }, deps, params }) => {
    void queryClient.prefetchQuery(
      ccuHistoryQuery(params.universeId, deps.range)
    )
    if (params.universeId !== ROBLOX_AGGREGATE_UNIVERSE_ID) {
      void queryClient.prefetchQuery(snapshotDaysQuery(params.universeId))
      void queryClient.prefetchQuery(dailySeriesQuery(params.universeId))
      if (deps.at !== undefined) {
        void queryClient.prefetchQuery(
          historicalSnapshotQuery(params.universeId, deps.at)
        )
      }
    }
    await queryClient.ensureQueryData(gameDetailQuery(params.universeId))
  },
  remountDeps: ({ params }) => params.universeId,
  pendingComponent: GameDetailSkeleton,
  errorComponent: GameDetailError,
  component: GameDetailPage,
})

function GameDetailPage() {
  const { universeId } = Route.useParams()
  const { at, range } = Route.useSearch()
  const navigate = Route.useNavigate()

  function handleRangeChange(nextRange: CcuRange) {
    void navigate({
      search: (previous) => ({ ...previous, range: nextRange }),
      replace: true,
    })
  }

  if (universeId === ROBLOX_AGGREGATE_UNIVERSE_ID) {
    return <RobloxDetailView range={range} onRangeChange={handleRangeChange} />
  }

  return (
    <GameDetailView
      universeId={universeId}
      range={range}
      at={at}
      onRangeChange={handleRangeChange}
      onSnapshotDayChange={(dayKey) => {
        void navigate({
          search: (previous) =>
            dayKey === undefined
              ? { range: previous.range }
              : { ...previous, at: dayKey },
          replace: true,
        })
      }}
    />
  )
}

function GameDetailError({ error, reset }: ErrorComponentProps) {
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return <NotIndexedView />
  }

  return (
    <>
      <div className="px-6 pt-6">
        <BackLink to={HOME_ROUTE} label="Games" />
      </div>
      <RouteError error={error} reset={reset} />
    </>
  )
}
