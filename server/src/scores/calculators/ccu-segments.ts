import { DAY_MS, utcDayStart } from "@shared/time"

export interface CcuSegment {
  startTs: number
  endTs: number
  ccu: number
}

export function forEachDaySlice(
  segments: readonly CcuSegment[],
  windowStart: number,
  now: number,
  visit: (dayStart: number, ccu: number, sliceMs: number) => void
): void {
  for (const segment of segments) {
    if (segment.ccu <= 0) continue
    const segmentEnd = Math.min(segment.endTs, now)
    let cursor = Math.max(segment.startTs, windowStart)
    while (cursor < segmentEnd) {
      const dayStart = utcDayStart(cursor)
      const sliceEnd = Math.min(segmentEnd, dayStart + DAY_MS)
      visit(dayStart, segment.ccu, sliceEnd - cursor)
      cursor = sliceEnd
    }
  }
}
