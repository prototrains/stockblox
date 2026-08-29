import type { Treaty } from "@elysiajs/eden"
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"

import type { InsightKind } from "@shared/insights"
import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

const GENERATION_POLL_INTERVAL_MS = 4000
const SNAPSHOT_STALE_TIME_MS = 10 * 60_000

type GameRoute = ReturnType<typeof client.api.games>

export type CcuRange = Treaty.Data<GameRoute["ccu"]["get"]>["range"]

export type GameDetail = Treaty.Data<GameRoute["get"]>

export type GameScore = Treaty.Data<GameRoute["score"]["get"]>

export type DailySeriesPoint = Treaty.Data<
  GameRoute["series"]["get"]
>["points"][number]

export type HourlyVisitsPoint = Treaty.Data<
  GameRoute["series"]["get"]
>["hourlyVisits"][number]

export type AnalysisPayload = Treaty.Data<GameRoute["ai"]["get"]>

export type AnalysisContent = Extract<
  AnalysisPayload,
  { status: "ready" }
>["content"]

type RevenuePayload = Treaty.Data<GameRoute["revenue"]["get"]>

export type RevenueContent = Extract<
  RevenuePayload,
  { status: "ready" }
>["content"]

export type ContactDetails = Extract<
  Treaty.Data<GameRoute["contact"]["get"]>,
  { status: "ready" }
>["payload"]

export type HistorySnapshot = Treaty.Data<GameRoute["history"]["get"]>

export type HistoricalGame = Extract<
  HistorySnapshot,
  { status: "ready" }
>["game"]

function generationPollInterval(
  payload: AnalysisPayload | RevenuePayload | undefined
): number | false {
  return payload?.status === "generating" ? GENERATION_POLL_INTERVAL_MS : false
}

export function gameDetailQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.detail(universeId),
    queryFn: ({ signal }) =>
      unwrap(client.api.games({ universeId }).get({ fetch: { signal } })),
  })
}

export function ccuHistoryQuery(universeId: number, range: CcuRange) {
  return queryOptions({
    queryKey: queryKeys.games.ccu(universeId, range),
    queryFn: ({ signal }) =>
      unwrap(
        client.api
          .games({ universeId })
          .ccu.get({ query: { range }, fetch: { signal } })
      ),
  })
}

export function ccuCandlesQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.ccuCandles(universeId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.games({ universeId }).ccu.candles.get({ fetch: { signal } })
      ),
  })
}

export function dailySeriesQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.series(universeId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.games({ universeId }).series.get({ fetch: { signal } })
      ),
  })
}

export function creatorPortfolioQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.portfolio(universeId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.games({ universeId }).portfolio.get({ fetch: { signal } })
      ),
  })
}

export function gameScoreQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.score(universeId),
    queryFn: ({ signal }) =>
      unwrap(client.api.games({ universeId }).score.get({ fetch: { signal } })),
  })
}

export function analysisQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.insight(universeId, "analysis"),
    queryFn: ({ signal }) =>
      unwrap(client.api.games({ universeId }).ai.get({ fetch: { signal } })),
    refetchInterval: (query) => generationPollInterval(query.state.data),
  })
}

export function revenueQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.insight(universeId, "revenue"),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.games({ universeId }).revenue.get({ fetch: { signal } })
      ),
    refetchInterval: (query) => generationPollInterval(query.state.data),
  })
}

export function gameContactQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.contact(universeId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.games({ universeId }).contact.get({ fetch: { signal } })
      ),
  })
}

export function snapshotDaysQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.games.snapshotDates(universeId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api
          .games({ universeId })
          .history.dates.get({ fetch: { signal } })
      ),
  })
}

export function historicalSnapshotQuery(
  universeId: number,
  dayKey: string | null
) {
  return queryOptions({
    queryKey: queryKeys.games.history(universeId, dayKey),
    queryFn:
      dayKey === null
        ? skipToken
        : ({ signal }: { signal: AbortSignal }) =>
            unwrap(
              client.api
                .games({ universeId })
                .history.get({ query: { at: dayKey }, fetch: { signal } })
            ),
    placeholderData: keepPreviousData,
    staleTime: SNAPSHOT_STALE_TIME_MS,
  })
}

function useInsightGeneration<Payload>(
  universeId: number,
  kind: InsightKind,
  generate: (force: boolean) => Promise<Payload>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ force }: { force: boolean }) => generate(force),
    onSuccess: (payload) => {
      queryClient.setQueryData<Payload>(
        queryKeys.games.insight(universeId, kind),
        payload
      )
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.games.insights(universeId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.games.score(universeId),
        }),
      ])
    },
  })
}

export function useStartAnalysis(universeId: number) {
  return useInsightGeneration(universeId, "analysis", (force) =>
    unwrap(client.api.games({ universeId }).ai.generate.post({ force }))
  )
}

export function useStartRevenue(universeId: number) {
  return useInsightGeneration(universeId, "revenue", (force) =>
    unwrap(client.api.games({ universeId }).revenue.generate.post({ force }))
  )
}

export function useRefreshContact(universeId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(client.api.games({ universeId }).contact.post()),
    onSuccess: (payload) => {
      queryClient.setQueryData(gameContactQuery(universeId).queryKey, payload)
    },
  })
}
