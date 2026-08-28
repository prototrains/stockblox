import type { ReactNode } from "react"

import { ErrorState, StaleBanner } from "@web/components/shared/state-view"
import type { ApiError } from "@web/lib/api/errors"

interface QuerySource<Data> {
  data: Data | undefined
  error: ApiError | null
  isFetching: boolean
  refetch: () => Promise<unknown>
}

interface QueryViewProps<Data> {
  query: QuerySource<Data>
  loading: ReactNode
  empty?: { when: (data: Data) => boolean; view: ReactNode }
  children: (data: Data) => ReactNode
}

export function QueryView<Data>({
  query,
  loading,
  empty,
  children,
}: QueryViewProps<Data>) {
  const { data, error, isFetching } = query

  function handleRetry() {
    void query.refetch()
  }

  if (data === undefined) {
    if (error !== null) {
      return <ErrorState error={error} onRetry={handleRetry} />
    }
    return (
      <output className="block">
        <span className="sr-only">Loading...</span>
        {loading}
      </output>
    )
  }

  if (empty?.when(data) === true) return empty.view

  return (
    <>
      {error !== null && <StaleBanner onRetry={handleRetry} />}
      <output aria-live="polite" className="sr-only">
        {isFetching ? "Refreshing" : ""}
      </output>
      {children(data)}
    </>
  )
}
