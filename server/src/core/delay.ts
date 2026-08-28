interface BackoffOptions {
  baseMs: number
  maxMs: number
}

const BACKOFF_JITTER_RATIO = 0.2

export function delay(
  milliseconds: number,
  signal?: AbortSignal
): Promise<void> {
  if (signal?.aborted === true) return Promise.resolve()
  const { promise, resolve } = Promise.withResolvers<void>()
  const timer = setTimeout(
    () => {
      resolve()
    },
    Math.max(0, milliseconds)
  )
  const handleAbort = (): void => {
    clearTimeout(timer)
    resolve()
  }
  signal?.addEventListener("abort", handleAbort, { once: true })
  return promise.finally(() => {
    signal?.removeEventListener("abort", handleAbort)
  })
}

export function backoffDelayMs(
  attempt: number,
  options: BackoffOptions
): number {
  const step = Math.max(0, Math.floor(attempt) - 1)
  const growth = Math.min(options.maxMs, options.baseMs * 2 ** step)
  const jitter = 1 + (Math.random() * 2 - 1) * BACKOFF_JITTER_RATIO
  return Math.round(Math.min(options.maxMs, Math.max(0, growth * jitter)))
}
