interface LastUsedValue<Value> {
  read: () => Value | null
  write: (value: Value) => void
}

export function lastUsedValue<Value>(
  storageKey: string,
  parse: (stored: unknown) => Value | null
): LastUsedValue<Value> {
  let loaded = false
  let cached: Value | null = null

  return {
    read() {
      if (loaded) return cached
      loaded = true
      try {
        const stored = window.localStorage.getItem(storageKey)
        const decoded: unknown = stored === null ? null : JSON.parse(stored)
        cached = decoded === null ? null : parse(decoded)
      } catch {
        cached = null
      }
      return cached
    },
    write(value) {
      loaded = true
      cached = value
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(value))
      } catch {}
    },
  }
}
