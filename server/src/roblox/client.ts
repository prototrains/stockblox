import type { Static, TSchema } from "@sinclair/typebox"
import type { TypeCheck } from "@sinclair/typebox/compiler"

import { config } from "@server/config"
import { backoffDelayMs, delay } from "@server/core/delay"
import { isAbortError } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import {
  acquireRequestSlot,
  type EndpointFamily,
  penalizeFamily,
} from "@server/roblox/limits"
import { SECOND_MS } from "@shared/time"

const log = createLogger("roblox")

const MAX_ATTEMPTS = 4
const REQUEST_TIMEOUT_MS = 15 * SECOND_MS
const RETRY_BACKOFF = { baseMs: 500, maxMs: 8 * SECOND_MS }
const UNRECOVERABLE_STATUSES = new Set([400, 403, 404])

const ACCEPT_JSON = "application/json, text/plain, */*"
const ACCEPT_HTML = "text/html,application/xhtml+xml"
const ACCEPT_IMAGE = "image/avif,image/webp,image/png,image/*"
const ACCEPT_LANGUAGE = "en-US,en;q=0.9"
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36"

type RobloxAuthMode = "none" | "optional" | "required"

interface OutboundRequest {
  family: EndpointFamily
  url: string
  accept: string
  auth: RobloxAuthMode
  body: string | undefined
}

interface RobloxJsonRequest<Schema extends TSchema> {
  family: EndpointFamily
  url: string
  checker: TypeCheck<Schema>
  auth: RobloxAuthMode
  jsonBody?: unknown
}

export interface RobloxImage {
  bytes: Uint8Array
  contentType: string
}

let shutdownSignal: AbortSignal | null = null

export function bindRobloxShutdownSignal(signal: AbortSignal): void {
  shutdownSignal = signal
}

function shuttingDown(): boolean {
  return shutdownSignal?.aborted === true
}

function requestSignal(): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  if (shutdownSignal === null) return timeout
  return AbortSignal.any([timeout, shutdownSignal])
}

function buildHeaders(request: OutboundRequest): Record<string, string> {
  const headers: Record<string, string> = {
    accept: request.accept,
    "accept-language": ACCEPT_LANGUAGE,
    "user-agent": USER_AGENT,
  }
  if (request.body !== undefined) {
    headers["content-type"] = "application/json"
  }
  if (request.auth !== "none" && config.robloSecurity !== null) {
    headers["cookie"] = `.ROBLOSECURITY=${config.robloSecurity}`
  }
  return headers
}

async function readJson<Schema extends TSchema>(
  response: Response,
  checker: TypeCheck<Schema>,
  family: EndpointFamily
): Promise<Static<Schema> | null> {
  let parsed: unknown
  try {
    const text = await response.text()
    if (text.trim() === "") return null
    parsed = JSON.parse(text)
  } catch (error) {
    log.debug("Could not parse a Roblox response body as JSON", {
      family,
      error,
    })
    return null
  }

  if (checker.Check(parsed)) return parsed

  const [firstError] = checker.Errors(parsed)
  log.warn("A Roblox response did not match its expected schema", {
    family,
    errorPath: firstError?.path,
    errorMessage: firstError?.message,
  })
  return null
}

async function readText(response: Response): Promise<string | null> {
  const text = await response.text()
  return text.length > 0 ? text : null
}

async function readImage(response: Response): Promise<RobloxImage | null> {
  const contentType = response.headers.get("content-type")
  if (contentType === null || !contentType.startsWith("image/")) {
    await response.body?.cancel()
    return null
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  return bytes.byteLength > 0 ? { bytes, contentType } : null
}

async function execute<Value>(
  request: OutboundRequest,
  readBody: (response: Response) => Promise<Value | null>
): Promise<Value | null> {
  if (request.auth === "required" && config.robloSecurity === null) return null

  const { family, url } = request
  const method = request.body === undefined ? "GET" : "POST"
  let lastFailure = "no attempt completed"

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (shuttingDown()) return null
    const granted = await acquireRequestSlot(
      family,
      shutdownSignal ?? undefined
    )
    if (!granted) return null

    try {
      const response = await fetch(url, {
        method,
        headers: buildHeaders(request),
        body: request.body ?? null,
        signal: requestSignal(),
      })

      if (response.status === 200) return await readBody(response)
      await response.body?.cancel()

      if (response.status === 429) {
        penalizeFamily(family)
        lastFailure = "429 throttled"
        continue
      }

      if (UNRECOVERABLE_STATUSES.has(response.status)) {
        log.warn(
          "Roblox returned an unrecoverable response, so the request will not be retried",
          { family, method, status: response.status }
        )
        return null
      }

      lastFailure = `HTTP ${response.status}`
      log.warn(
        "Roblox returned an unexpected HTTP status; the request will be retried",
        { family, method, status: response.status }
      )
    } catch (error) {
      if (shuttingDown() || isAbortError(error)) return null
      lastFailure = String(error)
      log.warn("A Roblox request failed before a response was received", {
        family,
        method,
        attempt,
        error,
      })
    }

    if (attempt < MAX_ATTEMPTS) {
      await delay(
        backoffDelayMs(attempt, RETRY_BACKOFF),
        shutdownSignal ?? undefined
      )
    }
  }

  log.warn("A Roblox request gave up after exhausting all retry attempts", {
    family,
    method,
    url,
    lastFailure,
  })
  return null
}

export function requestRobloxJson<Schema extends TSchema>(
  request: RobloxJsonRequest<Schema>
): Promise<Static<Schema> | null> {
  return execute(
    {
      family: request.family,
      url: request.url,
      accept: ACCEPT_JSON,
      auth: request.auth,
      body:
        request.jsonBody === undefined
          ? undefined
          : JSON.stringify(request.jsonBody),
    },
    (response) => readJson(response, request.checker, request.family)
  )
}

export function requestRobloxText(
  family: EndpointFamily,
  url: string
): Promise<string | null> {
  return execute(
    { family, url, accept: ACCEPT_HTML, auth: "none", body: undefined },
    readText
  )
}

export function requestRobloxImage(
  family: EndpointFamily,
  url: string
): Promise<RobloxImage | null> {
  return execute(
    { family, url, accept: ACCEPT_IMAGE, auth: "none", body: undefined },
    readImage
  )
}
