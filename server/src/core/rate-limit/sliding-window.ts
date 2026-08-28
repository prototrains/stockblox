import { MINUTE_MS } from "@shared/time"

interface RateLimiterSnapshot {
  maxRequests: number
  effectiveMax: number
  windowMs: number
  pausedForMs: number
}

interface Waiter {
  grant: () => void
}

const RECOVERY_STEP_MS = 5 * MINUTE_MS
const REPEAT_PENALTY_WINDOWS = 3

export class SlidingWindowLimiter {
  readonly #maxRequests: number
  readonly #windowMs: number
  readonly #grantedAt: number[] = []
  readonly #waiters: Waiter[] = []
  #effectiveMax: number
  #adjustedAt = 0
  #penalizedAt = 0
  #pausedUntil = 0
  #wakeTimer: ReturnType<typeof setTimeout> | null = null

  constructor(maxRequests: number, windowMs: number) {
    this.#maxRequests = maxRequests
    this.#windowMs = windowMs
    this.#effectiveMax = maxRequests
  }

  acquire(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted === true) return Promise.reject(signal.reason)
    const { promise, resolve, reject } = Promise.withResolvers<void>()
    const waiter: Waiter = {
      grant: () => {
        resolve()
      },
    }
    if (signal !== undefined) {
      const handleAbort = (): void => {
        const queuedIndex = this.#waiters.indexOf(waiter)
        if (queuedIndex !== -1) this.#waiters.splice(queuedIndex, 1)
        reject(signal.reason)
      }
      waiter.grant = (): void => {
        signal.removeEventListener("abort", handleAbort)
        resolve()
      }
      signal.addEventListener("abort", handleAbort, { once: true })
    }
    this.#waiters.push(waiter)
    this.#pump()
    return promise
  }

  penalize(): void {
    const now = Date.now()
    if (now < this.#pausedUntil) return
    if (now - this.#penalizedAt < this.#windowMs * REPEAT_PENALTY_WINDOWS) {
      this.#effectiveMax = Math.max(1, this.#effectiveMax - 1)
      this.#adjustedAt = now
    }
    this.#penalizedAt = now
    this.#pausedUntil = now + this.#windowMs
    this.#scheduleWake()
  }

  snapshot(): RateLimiterSnapshot {
    const now = Date.now()
    this.#prune(now)
    this.#recover(now)
    return {
      maxRequests: this.#maxRequests,
      effectiveMax: this.#effectiveMax,
      windowMs: this.#windowMs,
      pausedForMs: Math.max(0, this.#pausedUntil - now),
    }
  }

  #recover(now: number): void {
    if (this.#effectiveMax >= this.#maxRequests) return
    if (now - this.#adjustedAt < RECOVERY_STEP_MS) return
    this.#effectiveMax += 1
    this.#adjustedAt = now
  }

  #prune(now: number): void {
    const cutoff = now - this.#windowMs
    const firstLive = this.#grantedAt.findIndex(
      (grantedAt) => grantedAt > cutoff
    )
    this.#grantedAt.splice(
      0,
      firstLive === -1 ? this.#grantedAt.length : firstLive
    )
  }

  #pump(): void {
    const now = Date.now()
    this.#prune(now)
    this.#recover(now)
    while (
      now >= this.#pausedUntil &&
      this.#grantedAt.length < this.#effectiveMax
    ) {
      const waiter = this.#waiters.shift()
      if (waiter === undefined) break
      this.#grantedAt.push(now)
      waiter.grant()
    }
    this.#scheduleWake()
  }

  #scheduleWake(): void {
    if (this.#wakeTimer !== null) {
      clearTimeout(this.#wakeTimer)
      this.#wakeTimer = null
    }
    if (this.#waiters.length === 0) return

    const now = Date.now()
    const [oldestGrant] = this.#grantedAt
    const windowClearsAt =
      this.#grantedAt.length >= this.#effectiveMax && oldestGrant !== undefined
        ? oldestGrant + this.#windowMs
        : now
    const wakeAt = Math.max(windowClearsAt, this.#pausedUntil)

    this.#wakeTimer = setTimeout(
      () => {
        this.#wakeTimer = null
        this.#pump()
      },
      Math.max(0, wakeAt - now)
    )
  }
}
