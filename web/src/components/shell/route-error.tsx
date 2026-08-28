import { useQueryErrorResetBoundary } from "@tanstack/react-query"
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router"

import { PageShell } from "@web/components/shared/page-shell"
import { ErrorState, StateView } from "@web/components/shared/state-view"
import { Button } from "@web/components/ui/button"
import { Icons } from "@web/lib/icons"

const CHUNK_LOAD_FAILURE_PATTERNS = [
  "failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "importing a module script failed",
  "unable to preload css",
]

function isChunkLoadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const message = error.message.toLowerCase()
  return CHUNK_LOAD_FAILURE_PATTERNS.some((pattern) =>
    message.includes(pattern)
  )
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const queryErrorBoundary = useQueryErrorResetBoundary()

  if (isChunkLoadFailure(error)) {
    return (
      <PageShell>
        <StateView
          icon={Icons.Refresh}
          headingLevel={1}
          title="App updated"
          description="A new version shipped while this tab was open. Reload to continue."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
            >
              Reload
            </Button>
          }
        />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <ErrorState
        error={error}
        headingLevel={1}
        onRetry={() => {
          queryErrorBoundary.reset()
          reset()
          void router.invalidate()
        }}
      />
    </PageShell>
  )
}
