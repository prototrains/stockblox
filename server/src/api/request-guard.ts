import { Elysia } from "elysia"

import { bearerToken, requireVerifiedUser } from "@server/api/auth"
import { enforceSharedRateLimit } from "@server/api/lifecycle"
import { badRequest, unauthorized } from "@server/core/errors"

const KILOBYTE = 1024
const MEGABYTE = 1024 * KILOBYTE

const MAX_JSON_BODY_BYTES = 64 * KILOBYTE
const MULTIPART_OVERHEAD_BYTES = 64 * KILOBYTE

const UPLOAD_LIMIT_BYTES: Readonly<Record<string, number>> = {
  "/api/me/avatar": 5 * MEGABYTE + MULTIPART_OVERHEAD_BYTES,
  "/api/voice/transcribe": 4 * MEGABYTE + MULTIPART_OVERHEAD_BYTES,
}

export const MAX_REQUEST_BODY_BYTES = Math.max(
  ...Object.values(UPLOAD_LIMIT_BYTES)
)

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])
const TRAILING_SLASHES = /\/+$/

function declaredBodyBytes(request: Request): number | null {
  const declared = request.headers.get("content-length")
  if (declared !== null) return Number(declared)
  return request.body === null ? 0 : null
}

export const requestGuard = new Elysia({ name: "request-guard" })
  .onRequest(async ({ request, server, set }) => {
    if (!WRITE_METHODS.has(request.method)) return
    const token = bearerToken(request.headers.get("authorization"))
    if (token === null) throw unauthorized("Sign in to continue.")

    const bodyBytes = declaredBodyBytes(request)
    if (bodyBytes !== null && bodyBytes <= MAX_JSON_BODY_BYTES) return

    const path = new URL(request.url).pathname.replace(TRAILING_SLASHES, "")
    const limitBytes = UPLOAD_LIMIT_BYTES[path] ?? MAX_JSON_BODY_BYTES
    if (bodyBytes !== null && !(bodyBytes <= limitBytes)) {
      throw badRequest("That upload is too large.")
    }
    const userId = await requireVerifiedUser(token, server, request, set)
    enforceSharedRateLimit("upload", userId, set.headers)
  })
  .as("global")
