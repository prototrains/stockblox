import { DAY_MS } from "@shared/time"
import type { CcuRange } from "@web/features/game-detail/queries"

export const CCU_RANGES = [
  "24h",
  "7d",
  "30d",
] as const satisfies readonly CcuRange[]

export const CCU_RANGE_WINDOW_MS = {
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
  "30d": 30 * DAY_MS,
} satisfies Record<CcuRange, number>

export type DayRange = "30d" | "90d" | "1y"

export const DAY_RANGE_DAYS = {
  "30d": 30,
  "90d": 90,
  "1y": 365,
} satisfies Record<DayRange, number>

export const DAY_RANGE_OPTIONS: readonly {
  value: DayRange
  label: string
  ariaLabel: string
}[] = [
  { value: "30d", label: "30d", ariaLabel: "Show the last 30 days" },
  { value: "90d", label: "90d", ariaLabel: "Show the last 90 days" },
  { value: "1y", label: "1y", ariaLabel: "Show the last year" },
]
