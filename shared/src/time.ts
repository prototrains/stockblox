export const SECOND_MS = 1000
export const MINUTE_MS = 60 * SECOND_MS
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS

export const MINUTES_PER_DAY = DAY_MS / MINUTE_MS

export const DAY_KEY_PATTERN = String.raw`^\d{4}-\d{2}-\d{2}$`

const DAY_KEY_LENGTH = 10

const dayKeyShape = new RegExp(DAY_KEY_PATTERN)

export function utcDayStart(timestamp: number): number {
  return Math.floor(timestamp / DAY_MS) * DAY_MS
}

export function utcHourStart(timestamp: number): number {
  return Math.floor(timestamp / HOUR_MS) * HOUR_MS
}

export function dayKeyFromEpochMs(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, DAY_KEY_LENGTH)
}

export function epochMsFromIso(
  value: string | null | undefined
): number | null {
  if (value === null || value === undefined) return null
  if (value.trim().length === 0) return null
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function epochMsFromDayKey(dayKey: string): number | null {
  if (!dayKeyShape.test(dayKey)) return null
  return epochMsFromIso(`${dayKey}T00:00:00.000Z`)
}
