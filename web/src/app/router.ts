import type { UserResource } from "@clerk/react/types"
import type { QueryClient } from "@tanstack/react-query"
import { createRouter } from "@tanstack/react-router"

import { queryClient } from "@web/app/query-client"
import { RouteError } from "@web/components/shell/route-error"
import { RoutePending } from "@web/components/shell/route-pending"
import { routeTree } from "@web/routeTree.gen"

export interface RouterContext {
  queryClient: QueryClient
  auth: { isSignedIn: boolean; user: UserResource | null }
}

export const router = createRouter({
  routeTree,
  context: {
    queryClient,
    auth: { isSignedIn: false, user: null },
  },
  defaultPreload: "intent",
  defaultPreloadDelay: 300,
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: RouteError,
  defaultPendingComponent: RoutePending,
  defaultPendingMs: 120,
  defaultPendingMinMs: 320,
  scrollRestoration: true,
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
