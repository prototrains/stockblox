import { QueryCache, QueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { ApiError, apiErrorMessage } from "@web/lib/api/errors"

const MAX_QUERY_RETRIES = 2
const RETRY_BASE_DELAY_MS = 1000
const MAX_RETRY_DELAY_MS = 8000
const DEFAULT_STALE_TIME_MS = 30_000
const DEFAULT_GC_TIME_MS = 15 * 60_000

function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false
  if (!(error instanceof ApiError)) return false
  return error.status < 400 || error.status >= 500
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: DEFAULT_STALE_TIME_MS,
      gcTime: DEFAULT_GC_TIME_MS,
      retry: shouldRetryQuery,
      retryDelay: (attempt) =>
        Math.min(RETRY_BASE_DELAY_MS * 2 ** attempt, MAX_RETRY_DELAY_MS),
    },
    mutations: {
      retry: false,
    },
  },
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.state.data === undefined) return
      toast.error(apiErrorMessage(error), { id: query.queryHash })
    },
  }),
})
