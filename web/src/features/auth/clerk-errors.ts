import {
  isClerkAPIResponseError,
  isReverificationCancelledError,
} from "@clerk/react/errors"

const FALLBACK_MESSAGE = "The request failed."

export function clerkErrorMessage(error: unknown): string {
  if (isClerkAPIResponseError(error)) {
    const [firstError] = error.errors
    if (firstError === undefined) return FALLBACK_MESSAGE
    return firstError.longMessage ?? firstError.message
  }
  if (error instanceof Error && error.message.length > 0) return error.message
  return FALLBACK_MESSAGE
}

export function clerkFormErrorMessage(error: unknown): string | null {
  if (error === null || error === undefined) return null
  if (isReverificationCancelledError(error)) return null
  return clerkErrorMessage(error)
}
