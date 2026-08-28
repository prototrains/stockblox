import type { Treaty } from "@elysiajs/eden"

import type { ErrorCode, ErrorDetail, ErrorEnvelope } from "@shared/errors"

type ApiErrorCode = ErrorCode | "NETWORK"

const NETWORK_MESSAGE = "Could not reach the Acquiblox server."
const SERVER_MESSAGE = "The server returned an unexpected response."
const FALLBACK_MESSAGE = "The request failed."

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number
  readonly details: ErrorDetail | undefined

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    details?: ErrorDetail
  ) {
    super(message)
    this.name = "ApiError"
    this.code = code
    this.status = status
    this.details = details
  }
}

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: ApiError
  }
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false
  }
  const envelope = value.error
  return (
    typeof envelope === "object" &&
    envelope !== null &&
    "code" in envelope &&
    typeof envelope.code === "string" &&
    "message" in envelope &&
    typeof envelope.message === "string"
  )
}

function networkError(): ApiError {
  return new ApiError("NETWORK", NETWORK_MESSAGE, 0)
}

function apiErrorFromBody(body: unknown, status: number): ApiError {
  if (!isErrorEnvelope(body)) {
    return new ApiError("INTERNAL", SERVER_MESSAGE, status)
  }
  return new ApiError(
    body.error.code,
    body.error.message,
    status,
    body.error.details
  )
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message.length > 0) return error.message
  return FALLBACK_MESSAGE
}

type TreatyFailure = NonNullable<
  Treaty.TreatyResponse<{ 200: unknown }>["error"]
>

interface TreatyOutcome<Payload> {
  data: Payload | null
  error: TreatyFailure | null
  response: Response | undefined
  status: number
}

export async function unwrap<Payload>(
  call: Promise<TreatyOutcome<Payload>>
): Promise<Payload> {
  let outcome: TreatyOutcome<Payload>
  try {
    outcome = await call
  } catch {
    throw networkError()
  }
  if (outcome.error !== null) {
    if (outcome.response === undefined) throw networkError()
    throw apiErrorFromBody(outcome.error.value, outcome.status)
  }
  if (outcome.data === null) {
    throw new ApiError("INTERNAL", SERVER_MESSAGE, outcome.status)
  }
  return outcome.data
}
