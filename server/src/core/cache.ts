interface TtlCacheOptions {
  ttlMs: number
  capacity: number
}

interface CacheEntry<Value> {
  value: Value
  expiresAt: number
}

export class TtlCache<Key, Value> {
  readonly #entries = new Map<Key, CacheEntry<Value>>()
  readonly #ttlMs: number
  readonly #capacity: number

  constructor(options: TtlCacheOptions) {
    this.#ttlMs = options.ttlMs
    this.#capacity = options.capacity
  }

  get(key: Key): Value | undefined {
    const entry = this.#entries.get(key)
    if (entry === undefined) return undefined
    this.#entries.delete(key)
    if (entry.expiresAt <= Date.now()) return undefined
    this.#entries.set(key, entry)
    return entry.value
  }

  set(key: Key, value: Value, ttlMs: number = this.#ttlMs): void {
    this.#entries.delete(key)
    this.#entries.set(key, { value, expiresAt: Date.now() + ttlMs })
    this.#evictOverflow()
  }

  delete(key: Key): void {
    this.#entries.delete(key)
  }

  #evictOverflow(): void {
    if (this.#entries.size <= this.#capacity) return
    const now = Date.now()
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAt <= now) this.#entries.delete(key)
    }
    for (const key of this.#entries.keys()) {
      if (this.#entries.size <= this.#capacity) break
      this.#entries.delete(key)
    }
  }
}
