import { ratioPoints } from "@server/scores/calculators/signal-blend"

const NEUTRAL_FAVORITES_PER_VISIT = 0.004
const BOOKMARK_SPAN = 4

export function bookmarkPoints(favoritesPerVisit: number): number {
  return ratioPoints(
    favoritesPerVisit / NEUTRAL_FAVORITES_PER_VISIT,
    BOOKMARK_SPAN
  )
}
