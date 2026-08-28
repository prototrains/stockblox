export type ErrorCode =
  | "VALIDATION"
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "INTERNAL"
  | "GENERATION_COOLDOWN"
  | "GENERATION_IN_FLIGHT"
  | "OFFER_LOCKED"
  | "OFFER_CLOSED"
  | "LIMIT_REACHED"

export interface ValidationFieldError {
  path: string
  message: string
}

export interface ErrorDetailByCode {
  VALIDATION: { fields: ValidationFieldError[] }
  RATE_LIMITED: { retryAfterSeconds: number }
  GENERATION_COOLDOWN: { availableAtMs: number }
}

export type ErrorDetail = ErrorDetailByCode[keyof ErrorDetailByCode]

export interface ErrorEnvelope {
  error: {
    code: ErrorCode
    message: string
    details?: ErrorDetail
  }
}
