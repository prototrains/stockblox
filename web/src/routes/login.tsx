import { createFileRoute, redirect } from "@tanstack/react-router"

import { GradientBackdrop } from "@web/features/auth/gradient-backdrop"
import { LoginCard } from "@web/features/auth/login-card"
import {
  authRedirectTarget,
  parseAuthRedirectSearch,
} from "@web/features/auth/redirect"

export const Route = createFileRoute("/login")({
  validateSearch: parseAuthRedirectSearch,
  beforeLoad: ({ context, search }) => {
    if (context.auth.isSignedIn) {
      throw redirect({ href: authRedirectTarget(search.redirect) })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const redirectTo = Route.useSearch({
    select: (search) => authRedirectTarget(search.redirect),
  })

  return (
    <div className="relative flex min-h-svh w-full items-center justify-center p-6">
      <div className="absolute inset-0">
        <GradientBackdrop className="size-full" />
      </div>
      <div className="relative w-full max-w-sm">
        <LoginCard redirectTo={redirectTo} />
      </div>
    </div>
  )
}
