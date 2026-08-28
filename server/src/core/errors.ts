import type {
  ErrorCode,
  ErrorDetailByCode,
  ErrorEnvelope,
  ValidationFieldError,
} from "@shared/errors"

const ERROR_STATUS = {
  VALIDATION: 422,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  GENERATION_COOLDOWN: 429,
  GENERATION_IN_FLIGHT: 409,
  OFFER_LOCKED: 403,
  OFFER_CLOSED: 409,
  LIMIT_REACHED: 409,
} as const satisfies Record<ErrorCode, number>

type ErrorDetailFor<Code extends ErrorCode> =
  Code extends keyof ErrorDetailByCode ? ErrorDetailByCode[Code] : never

export class AppError<Code extends ErrorCode = ErrorCode> extends Error {
  readonly code: Code
  readonly status: number
  readonly details: ErrorDetailFor<Code> | undefined

  constructor(code: Code, message: string, details?: ErrorDetailFor<Code>) {
    super(message)
    this.name = "AppError"
    this.code = code
    this.status = ERROR_STATUS[code]
    this.details = details
  }
}

export function errorEnvelope(error: AppError): ErrorEnvelope {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details !== undefined && { details: error.details }),
    },
  }
}

export function notFound(message: string): AppError<"NOT_FOUND"> {
  return new AppError("NOT_FOUND", message)
}

export function badRequest(message: string): AppError<"BAD_REQUEST"> {
  return new AppError("BAD_REQUEST", message)
}

export function unauthorized(message: string): AppError<"UNAUTHORIZED"> {
  return new AppError("UNAUTHORIZED", message)
}

export function forbidden(message: string): AppError<"FORBIDDEN"> {
  return new AppError("FORBIDDEN", message)
}

export function internalError(message: string): AppError<"INTERNAL"> {
  return new AppError("INTERNAL", message)
}

export function rateLimited(
  message: string,
  retryAfterSeconds: number
): AppError<"RATE_LIMITED"> {
  return new AppError("RATE_LIMITED", message, { retryAfterSeconds })
}

export function validationFailed(
  message: string,
  fields: ValidationFieldError[]
): AppError<"VALIDATION"> {
  return new AppError("VALIDATION", message, { fields })
}
