import { DrizzleQueryError } from "drizzle-orm"
import { Elysia, type ValidationError } from "elysia"

import { config } from "@server/config"
import {
  AppError,
  badRequest,
  errorEnvelope,
  internalError,
  notFound,
  rateLimited,
  validationFailed,
} from "@server/core/errors"
import { isRecord } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { TokenBucketLimiter } from "@server/core/rate-limit/token-bucket"
import type { ValidationFieldError } from "@shared/errors"
import { MINUTE_MS } from "@shared/time"

const httpLog = createLogger("http")
const serverLog = createLogger("server")

const MAX_REPORTED_FIELDS = 20
const SWEEP_INTERVAL_MS = 5 * MINUTE_MS
const SITEWIDE_KEY = "everyone"

const UNSTORABLE_VALUE_CODES = new Set(["22003", "22021", "22P05"])

export const EXPOSED_RESPONSE_HEADERS = [
  "X-RateLimit-Limit",
  "X-RateLimit-Remaining",
  "X-RateLimit-Reset",
  "Retry-After",
  "X-Request-Id",
]

const rateLimiters = {
  ip: new TokenBucketLimiter("ip", config.rateLimits.ip),
  tokenVerification: new TokenBucketLimiter(
    "token-verification",
    config.rateLimits.tokenVerification
  ),
  user: new TokenBucketLimiter("user", config.rateLimits.user),
  upload: new TokenBucketLimiter("upload", config.rateLimits.upload),
  uploadSitewide: new TokenBucketLimiter(
    "upload-sitewide",
    config.rateLimits.uploadSitewide
  ),
  insightsGeneration: new TokenBucketLimiter(
    "insights-generation",
    config.rateLimits.insightsGeneration
  ),
  insightsGenerationSitewide: new TokenBucketLimiter(
    "insights-generation-sitewide",
    config.rateLimits.insightsGenerationSitewide
  ),
  voiceTurn: new TokenBucketLimiter("voice-turn", config.rateLimits.voiceTurn),
  voiceTurnSitewide: new TokenBucketLimiter(
    "voice-turn-sitewide",
    config.rateLimits.voiceTurnSitewide
  ),
  contactRefresh: new TokenBucketLimiter(
    "contact-refresh",
    config.rateLimits.contactRefresh
  ),
  offerUnlock: new TokenBucketLimiter(
    "offer-unlock",
    config.rateLimits.offerUnlock
  ),
  offerUnlockPerOffer: new TokenBucketLimiter(
    "offer-unlock-per-offer",
    config.rateLimits.offerUnlockPerOffer
  ),
} satisfies Record<keyof typeof config.rateLimits, TokenBucketLimiter>

export function enforceRateLimit(
  limiterName: keyof typeof rateLimiters,
  key: string,
  headers: Record<string, string | number>
): void {
  const result = rateLimiters[limiterName].consume(key)
  headers["x-ratelimit-limit"] = String(result.limit)
  headers["x-ratelimit-remaining"] = String(result.remaining)
  headers["x-ratelimit-reset"] = String(result.resetSeconds)
  if (result.allowed) return
  headers["retry-after"] = String(result.retryAfterSeconds)
  throw rateLimited(
    "Too many requests. Wait a moment and try again.",
    result.retryAfterSeconds
  )
}

export function enforceSharedRateLimit(
  feature: "insightsGeneration" | "upload" | "voiceTurn",
  userId: string,
  headers: Record<string, string | number>
): void {
  enforceRateLimit(feature, userId, headers)
  enforceRateLimit(`${feature}Sitewide`, SITEWIDE_KEY, headers)
}

let sweepTimer: ReturnType<typeof setInterval> | null = null

function sweepRateLimiters(): void {
  for (const limiter of Object.values(rateLimiters)) {
    const released = limiter.sweep()
    const evicted = limiter.drainEvicted()
    if (evicted === 0) continue
    httpLog.warn("A rate limiter evicted keys under pressure", {
      limiter: limiter.name,
      evicted,
      released,
      tracked: limiter.size,
    })
  }
}

interface RequestPeer {
  requestIP(request: Request): { address: string } | null
}

export function clientAddress(
  server: RequestPeer | null,
  request: Request
): string {
  if (config.trustProxy) {
    const connecting = request.headers.get("cf-connecting-ip")?.trim() ?? ""
    if (connecting.length > 0) return connecting
  }
  return server?.requestIP(request)?.address ?? "unknown"
}

function isUnstorableValue(error: unknown): boolean {
  if (!(error instanceof DrizzleQueryError)) return false
  const cause: unknown = error.cause
  return (
    isRecord(cause) &&
    typeof cause["code"] === "string" &&
    UNSTORABLE_VALUE_CODES.has(cause["code"])
  )
}

interface RequestRecord {
  requestId: string
  startedAt: number
}

const requestRecords = new WeakMap<Request, RequestRecord>()

function validationFields(
  error: Readonly<ValidationError>
): ValidationFieldError[] {
  const fields: ValidationFieldError[] = []
  for (const issue of error.all) {
    if (fields.length >= MAX_REPORTED_FIELDS) break
    fields.push({
      path: `${error.type}${issue.path}`,
      message: issue.summary ?? issue.message,
    })
  }
  return fields
}

export const httpLifecycle = new Elysia({ name: "http-lifecycle" })
  .onStart(() => {
    sweepTimer = setInterval(sweepRateLimiters, SWEEP_INTERVAL_MS)
    sweepTimer.unref()
  })
  .onStop(() => {
    if (sweepTimer === null) return
    clearInterval(sweepTimer)
    sweepTimer = null
  })
  .onRequest(({ request, server, set }) => {
    const requestId = crypto.randomUUID()
    requestRecords.set(request, { requestId, startedAt: performance.now() })
    set.headers["x-request-id"] = requestId
    set.headers["x-content-type-options"] = "nosniff"
    set.headers["cache-control"] = "no-store"
    enforceRateLimit("ip", clientAddress(server, request), set.headers)
  })
  .onError(({ code, error, path, request, route, set }) => {
    const tracked = requestRecords.get(request)
    const method = request.method
    const matched = route || path
    const where = { requestId: tracked?.requestId, method, route: matched }

    if (error instanceof AppError) {
      set.status = error.status
      httpLog.debug(`${method} ${matched} rejected: ${error.message}`, {
        ...where,
        code: error.code,
        status: error.status,
      })
      return errorEnvelope(error)
    }
    if (code === "VALIDATION") {
      const failure = validationFailed(
        "One or more request fields are invalid.",
        validationFields(error)
      )
      set.status = failure.status
      httpLog.debug(`${method} ${matched} failed request validation`, {
        ...where,
        fields: failure.details?.fields,
      })
      return errorEnvelope(failure)
    }
    if (isUnstorableValue(error)) {
      set.status = 400
      httpLog.warn(`${method} ${matched} sent a value that cannot be stored`, {
        ...where,
        error,
      })
      return errorEnvelope(badRequest("One of those values cannot be used."))
    }
    if (code === "NOT_FOUND") {
      set.status = 404
      httpLog.debug(`${method} ${path} matched no route`, where)
      return errorEnvelope(notFound("The requested route does not exist."))
    }
    if (code === "PARSE") {
      set.status = 400
      httpLog.warn(
        `${method} ${matched} sent a body that could not be parsed`,
        {
          ...where,
          error,
        }
      )
      return errorEnvelope(badRequest("The request body could not be parsed."))
    }
    set.status = 500
    serverLog.error(`Unhandled error while handling ${method} ${matched}`, {
      ...where,
      elysiaCode: code,
      error,
    })
    return errorEnvelope(internalError("An unexpected error occurred."))
  })
  .onAfterResponse(({ path, request, route, set }) => {
    const tracked = requestRecords.get(request)
    requestRecords.delete(request)
    const durationMs =
      tracked === undefined
        ? 0
        : Math.round(performance.now() - tracked.startedAt)
    const status = typeof set.status === "number" ? set.status : 200
    const matched = route || path
    const line = `${request.method} ${matched} ${status} ${durationMs}ms`
    const detail = { requestId: tracked?.requestId }
    if (status >= 500) httpLog.error(line, detail)
    else if (status >= 400) httpLog.warn(line, detail)
    else httpLog.info(line, detail)
  })
  .as("global")
