import { format } from "date-fns"

import type { ApiError } from "@web/lib/api/errors"

export function generationErrorMessage(
  error: ApiError | null,
  retryNoun: string
): string | null {
  if (error === null) return null
  if (error.code === "GENERATION_IN_FLIGHT") return null
  if (
    error.code === "GENERATION_COOLDOWN" &&
    error.details !== undefined &&
    "availableAtMs" in error.details
  ) {
    return `You can request another ${retryNoun} at ${format(error.details.availableAtMs, "h:mm a")}.`
  }
  return error.message
}
