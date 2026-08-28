import { config } from "@server/config"
import { isAbortError } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { SlidingWindowLimiter } from "@server/core/rate-limit/sliding-window"
import { MINUTE_MS, SECOND_MS } from "@shared/time"

const log = createLogger("roblox")

type TripCost = "free" | "window" | "lockout"

interface FamilyBudget {
  ceiling: number
  windowMs: number
  tripCost: TripCost
  apiShare: number
}

interface ReservePolicy {
  rate: number
  minimum: number
}

const RESERVE_POLICY = {
  free: { rate: 0, minimum: 0 },
  window: { rate: 0.05, minimum: 0 },
  lockout: { rate: 0.15, minimum: 1 },
} satisfies Record<TripCost, ReservePolicy>

const GAMES_INFO_WINDOW_MS = 30 * SECOND_MS

const FAMILY_BUDGETS = {
  "omni-search": {
    ceiling: 2,
    windowMs: SECOND_MS,
    tripCost: "free",
    apiShare: 0,
  },
  "explore-sorts": {
    ceiling: 120,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "explore-sort-content": {
    ceiling: 50,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  autocomplete: {
    ceiling: 100,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "omni-recommendation": {
    ceiling: 45,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "group-search": {
    ceiling: 295,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "group-games": {
    ceiling: 3,
    windowMs: SECOND_MS,
    tripCost: "free",
    apiShare: 0,
  },
  "games-info": {
    ceiling: 11,
    windowMs: GAMES_INFO_WINDOW_MS,
    tripCost: "lockout",
    apiShare: 0.1,
  },
  "games-votes": {
    ceiling: 200,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "thumbnails-icons": {
    ceiling: 1200,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "thumbnails-banners": {
    ceiling: 60,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "thumbnail-image": {
    ceiling: 600,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0,
  },
  "place-servers": {
    ceiling: 3,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 1,
  },
  "group-profile": {
    ceiling: 7,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0.6,
  },
  "group-social-links": {
    ceiling: 100,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 1,
  },
  "user-profile": {
    ceiling: 30,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 1,
  },
  "user-promotion-channels": {
    ceiling: 1000,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 1,
  },
  "game-social-links": {
    ceiling: 200,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 1,
  },
  "universe-badges": {
    ceiling: 100,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0.25,
  },
  "game-passes": {
    ceiling: 600,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0.1,
  },
  "developer-products": {
    ceiling: 200,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 0.25,
  },
  "store-page-scrape": {
    ceiling: 100,
    windowMs: MINUTE_MS,
    tripCost: "window",
    apiShare: 1,
  },
} satisfies Record<string, FamilyBudget>

export type EndpointFamily = keyof typeof FAMILY_BUDGETS

const runningOnApiRole = config.serviceRole === "api"

const limiters = new Map<EndpointFamily, SlidingWindowLimiter>()

function apiAllowance(budget: FamilyBudget, safeRequests: number): number {
  if (budget.apiShare === 0) return 0
  if (budget.apiShare === 1) return safeRequests
  return Math.max(1, Math.round(safeRequests * budget.apiShare))
}

function serviceBudget(budget: FamilyBudget): number {
  const policy = RESERVE_POLICY[budget.tripCost]
  const reserve = Math.max(
    policy.minimum,
    Math.floor(budget.ceiling * policy.rate)
  )
  const safeRequests = Math.max(1, budget.ceiling - reserve)
  const apiRequests = apiAllowance(budget, safeRequests)
  return Math.max(
    1,
    runningOnApiRole ? apiRequests : safeRequests - apiRequests
  )
}

function limiterFor(family: EndpointFamily): SlidingWindowLimiter {
  const existing = limiters.get(family)
  if (existing !== undefined) return existing
  const budget = FAMILY_BUDGETS[family]
  const created = new SlidingWindowLimiter(
    serviceBudget(budget),
    budget.windowMs
  )
  limiters.set(family, created)
  return created
}

function describeRequestRate(count: number, windowMs: number): string {
  if (windowMs === MINUTE_MS) return `${count} requests/min`
  if (windowMs === SECOND_MS) return `${count} requests/sec`
  return `${count} requests per ${Math.round(windowMs / SECOND_MS)}s`
}

export async function acquireRequestSlot(
  family: EndpointFamily,
  signal?: AbortSignal
): Promise<boolean> {
  try {
    await limiterFor(family).acquire(signal)
    return true
  } catch (error) {
    if (isAbortError(error)) return false
    throw error
  }
}

export function penalizeFamily(family: EndpointFamily): void {
  const limiter = limiterFor(family)
  limiter.penalize()
  const snapshot = limiter.snapshot()
  log.warn(
    `Roblox throttled ${family}; paused ${Math.round(snapshot.pausedForMs / SECOND_MS)}s, allowance now ${describeRequestRate(snapshot.effectiveMax, snapshot.windowMs)} (budget ${snapshot.maxRequests})`
  )
}

export function describeThrottledFamilies(): string {
  const throttled: string[] = []
  for (const [family, limiter] of limiters) {
    const snapshot = limiter.snapshot()
    if (snapshot.effectiveMax >= snapshot.maxRequests) continue
    throttled.push(
      `${family} ${describeRequestRate(snapshot.effectiveMax, snapshot.windowMs)} (own budget ${snapshot.maxRequests})`
    )
  }
  return throttled.join(", ")
}
