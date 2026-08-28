import { createFileRoute, redirect } from "@tanstack/react-router"

import { AppLayout } from "@web/components/shell/app-layout"

export const Route = createFileRoute("/_authed")({
  beforeLoad: ({ context, location }) => {
    const { isSignedIn, user } = context.auth
    if (!isSignedIn || user === null) {
      throw redirect({ to: "/login", search: { redirect: location.href } })
    }
    return { user }
  },
  component: AppLayout,
})
