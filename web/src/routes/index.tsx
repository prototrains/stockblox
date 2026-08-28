import { createFileRoute, redirect } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: HOME_ROUTE })
  },
})
