import { useSyncExternalStore } from "react"

const CLOCK_INTERVAL_MS = 30_000

const listeners = new Set<() => void>()

let currentInstant = Date.now()
let ticker: ReturnType<typeof setInterval> | null = null

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (ticker === null) {
    currentInstant = Date.now()
    ticker = setInterval(() => {
      currentInstant = Date.now()
      for (const notify of listeners) notify()
    }, CLOCK_INTERVAL_MS)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0 || ticker === null) return
    clearInterval(ticker)
    ticker = null
  }
}

function readInstant(): number {
  return currentInstant
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, readInstant)
}
