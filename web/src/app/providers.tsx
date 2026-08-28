import { ClerkProvider, useClerk, useUser } from "@clerk/react"
import type { UserResource } from "@clerk/react/types"
import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

import { HOME_ROUTE } from "@web/app/home-route"
import { queryClient } from "@web/app/query-client"
import { router } from "@web/app/router"
import { Toaster } from "@web/components/ui/sonner"
import { Spinner } from "@web/components/ui/spinner"
import { setSessionTokenReader } from "@web/lib/api/client"

function requirePublishableKey(): string {
  const key = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"]
  if (key === undefined || key.length === 0) {
    throw new Error(
      "VITE_CLERK_PUBLISHABLE_KEY is not set. Add it to the root .env file."
    )
  }
  return key
}

const publishableKey = requirePublishableKey()

interface SessionRouterProps {
  isSignedIn: boolean
  user: UserResource | null
}

function SessionRouter({ isSignedIn, user }: SessionRouterProps) {
  const userId = user?.id ?? null
  const settledUserId = useRef(userId)

  useEffect(() => {
    if (settledUserId.current === userId) return
    settledUserId.current = userId
    queryClient.clear()
    void router.invalidate()
  }, [userId])

  return (
    <RouterProvider router={router} context={{ auth: { isSignedIn, user } }} />
  )
}

function SessionGate() {
  const clerk = useClerk()
  const { isLoaded, isSignedIn, user } = useUser()

  useEffect(() => {
    setSessionTokenReader(
      () => clerk.session?.getToken() ?? Promise.resolve(null)
    )
  }, [clerk])

  if (!isLoaded) {
    return (
      <div className="bg-background flex h-svh items-center justify-center">
        <Spinner className="size-6" />
      </div>
    )
  }

  return <SessionRouter isSignedIn={isSignedIn} user={user} />
}

export function AppProviders() {
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      signInUrl="/login"
      signUpUrl="/login"
      signInFallbackRedirectUrl={HOME_ROUTE}
      signUpFallbackRedirectUrl={HOME_ROUTE}
      afterSignOutUrl="/login"
      routerPush={(to) => router.history.push(to)}
      routerReplace={(to) => router.history.replace(to)}
    >
      <QueryClientProvider client={queryClient}>
        <SessionGate />
        <Toaster position="bottom-right" />
      </QueryClientProvider>
    </ClerkProvider>
  )
}
