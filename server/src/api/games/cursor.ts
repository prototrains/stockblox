import { badRequest, type AppError } from "@server/core/errors"
import { readNumber } from "@server/core/guards"

const INVALID_CURSOR_MESSAGE = "The pagination cursor is not valid."

export interface ListCursor {
  sortKey: number | null
  universeId: number
}

export function invalidCursorError(): AppError<"BAD_REQUEST"> {
  return badRequest(INVALID_CURSOR_MESSAGE)
}

export function encodeListCursor(cursor: ListCursor): string {
  const payload = JSON.stringify([cursor.sortKey, cursor.universeId])
  return Buffer.from(payload, "utf8").toString("base64url")
}

export function decodeListCursor(encoded: string): ListCursor {
  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
  } catch {
    throw invalidCursorError()
  }
  if (!Array.isArray(parsed) || parsed.length !== 2) {
    throw invalidCursorError()
  }
  const [rawSortKey, rawUniverseId]: unknown[] = parsed
  const sortKey = rawSortKey === null ? null : readNumber(rawSortKey)
  if (rawSortKey !== null && sortKey === null) {
    throw invalidCursorError()
  }
  const universeId = readNumber(rawUniverseId)
  if (universeId === null || !Number.isInteger(universeId) || universeId <= 0) {
    throw invalidCursorError()
  }
  return { sortKey, universeId }
}
