import { createClerkClient, verifyToken } from "@clerk/backend"
import { Elysia } from "elysia"

import { clientAddress, enforceRateLimit } from "@server/api/lifecycle"
import { config } from "@server/config"
import { TtlCache } from "@server/core/cache"
import { unauthorized } from "@server/core/errors"
import { createLogger } from "@server/core/logger"
import { MINUTE_MS, SECOND_MS } from "@shared/time"

const log = createLogger("auth")

const clerkClient = createClerkClient({ secretKey: config.clerk.secretKey })

const USERNAME_TTL_MS = 5 * MINUTE_MS
const USERNAME_FAILURE_TTL_MS = 30 * SECOND_MS
const USERNAME_CACHE_CAPACITY = 2000

const BEARER_PREFIX = "Bearer "

const usernames = new TtlCache<string, string>({
  ttlMs: USERNAME_TTL_MS,
  capacity: USERNAME_CACHE_CAPACITY,
})

function fallbackUsername(userId: string): string {
  return `acq-${userId.slice(-6)}`
}

export async function resolveUsername(userId: string): Promise<string> {
  const cached = usernames.get(userId)
  if (cached !== undefined) return cached
  try {
    const user = await clerkClient.users.getUser(userId)
    const claimed =
      typeof user.username === "string" ? user.username.trim() : ""
    const resolved = claimed.length > 0 ? claimed : fallbackUsername(userId)
    usernames.set(userId, resolved)
    return resolved
  } catch (error) {
    log.warn("Failed to fetch the Clerk user", { userId, error })
    const fallback = fallbackUsername(userId)
    usernames.set(userId, fallback, USERNAME_FAILURE_TTL_MS)
    return fallback
  }
}

export function bearerToken(header: string | null | undefined): string | null {
  if (header?.startsWith(BEARER_PREFIX) !== true) return null
  const token = header.slice(BEARER_PREFIX.length).trim()
  return token.length > 0 ? token : null
}

async function verifiedUserId(token: string): Promise<string | null> {
  try {
    const claims = await verifyToken(token, {
      secretKey: config.clerk.secretKey,
      ...(config.clerk.jwtKey === null ? {} : { jwtKey: config.clerk.jwtKey }),
      authorizedParties: [...config.clerk.authorizedParties],
    })
    return claims.sub.length > 0 ? claims.sub : null
  } catch (error) {
    log.warn("Clerk token verification failed", error)
    return null
  }
}

export async function requireVerifiedUser(
  token: string,
  server: Parameters<typeof clientAddress>[0],
  request: Request,
  set: { headers: Record<string, string | number> }
): Promise<string> {
  enforceRateLimit(
    "tokenVerification",
    clientAddress(server, request),
    set.headers
  )
  const userId = await verifiedUserId(token)
  if (userId === null) {
    throw unauthorized("Your session is invalid or has expired.")
  }
  return userId
}

export const authMacro = new Elysia({ name: "auth" }).macro({
  auth: {
    async resolve({ headers, request, server, set }) {
      const token = bearerToken(headers["authorization"])
      if (token === null) throw unauthorized("Sign in to continue.")
      const userId = await requireVerifiedUser(token, server, request, set)
      enforceRateLimit("user", userId, set.headers)
      return { userId }
    },
  },
})
