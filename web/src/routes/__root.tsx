import { createRootRouteWithContext, Outlet } from "@tanstack/react-router"

import type { RouterContext } from "@web/app/router"
import { NotFoundPage } from "@web/components/shared/not-found"
import { RouteProgress } from "@web/components/shell/route-progress"

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
})

function RootLayout() {
  return (
    <>
      <RouteProgress />
      <Outlet />
    </>
  )
}
