import { SECOND_MS } from "@shared/time"

const MAX_BUCKETS = 20_000

export interface TokenBucketConfig {
  capacity: number
  refillPerSecond: number
}

interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetSeconds: number
  retryAfterSeconds: number
}

interface Bucket {
  tokens: number
  updatedAt: number
}

export class TokenBucketLimiter {
  readonly #buckets = new Map<string, Bucket>()
  readonly #capacity: number
  readonly #refillPerSecond: number
  readonly #name: string
  #evicted = 0

  constructor(name: string, limits: TokenBucketConfig) {
    this.#name = name
    this.#capacity = limits.capacity
    this.#refillPerSecond = limits.refillPerSecond
  }

  get name(): string {
    return this.#name
  }

  get size(): number {
    return this.#buckets.size
  }

  consume(key: string): RateLimitResult {
    const now = Date.now()
    const existing = this.#buckets.get(key)
    if (existing === undefined) {
      if (this.#buckets.size >= MAX_BUCKETS) this.#evictOldest()
    } else {
      this.#buckets.delete(key)
    }

    const available =
      existing === undefined ? this.#capacity : this.#refilled(existing, now)
    const allowed = available >= 1
    const tokens = allowed ? available - 1 : available
    this.#buckets.set(key, { tokens, updatedAt: now })

    return {
      allowed,
      limit: this.#capacity,
      remaining: Math.floor(tokens),
      resetSeconds: Math.ceil(
        (this.#capacity - tokens) / this.#refillPerSecond
      ),
      retryAfterSeconds: allowed
        ? 0
        : Math.max(1, Math.ceil((1 - tokens) / this.#refillPerSecond)),
    }
  }

  sweep(): number {
    const now = Date.now()
    let removed = 0
    for (const [key, bucket] of this.#buckets) {
      if (this.#refilled(bucket, now) < this.#capacity) continue
      this.#buckets.delete(key)
      removed += 1
    }
    return removed
  }

  drainEvicted(): number {
    const evicted = this.#evicted
    this.#evicted = 0
    return evicted
  }

  #refilled(bucket: Bucket, now: number): number {
    const elapsedSeconds = Math.max(0, (now - bucket.updatedAt) / SECOND_MS)
    return Math.min(
      this.#capacity,
      bucket.tokens + elapsedSeconds * this.#refillPerSecond
    )
  }

  #evictOldest(): void {
    const oldest = this.#buckets.keys().next().value
    if (oldest === undefined) return
    this.#buckets.delete(oldest)
    this.#evicted += 1
  }
}
