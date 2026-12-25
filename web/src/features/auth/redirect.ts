import type { SearchSchemaInput } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"

interface AuthRedirectSearch {
  redirect?: string
}

export function parseAuthRedirectSearch(
  raw: AuthRedirectSearch & SearchSchemaInput
): AuthRedirectSearch {
  const target = raw.redirect
  if (typeof target !== "string" || !target.startsWith("/")) return {}
  try {
    const resolved = new URL(target, window.location.origin)
    const { hash, origin, pathname, search } = resolved
    if (origin !== window.location.origin || pathname.startsWith("//")) {
      return {}
    }
    return { redirect: `${pathname}${search}${hash}` }
  } catch {
    return {}
  }
}

export function authRedirectTarget(redirect: string | undefined): string {
  return redirect ?? HOME_ROUTE
}
