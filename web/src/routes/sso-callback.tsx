import { createFileRoute } from "@tanstack/react-router"

import { BrandWordmark } from "@web/components/brand/brand-wordmark"
import { Spinner } from "@web/components/ui/spinner"
import { parseAuthRedirectSearch } from "@web/features/auth/redirect"
import { useSsoCompletion } from "@web/features/auth/use-sso-completion"

export const Route = createFileRoute("/sso-callback")({
  validateSearch: parseAuthRedirectSearch,
  component: SsoCallbackPage,
})

function SsoCallbackPage() {
  const redirectTo = Route.useSearch({ select: (search) => search.redirect })
  useSsoCompletion(redirectTo)

  return (
    <div className="flex min-h-svh items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <BrandWordmark className="h-7 w-auto" />
        <Spinner className="size-6" />
        <div id="clerk-captcha" className="empty:hidden" />
      </div>
    </div>
  )
}
