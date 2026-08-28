import { backoffDelayMs, delay } from "@server/core/delay"
import { createLogger } from "@server/core/logger"
import { MINUTE_MS, SECOND_MS } from "@shared/time"

const log = createLogger("pipeline-supervisor")

const RESTART_BACKOFF = { baseMs: SECOND_MS, maxMs: MINUTE_MS }

export interface LoopContext {
  signal: AbortSignal
  markProgress: () => void
}

export interface LoopDefinition {
  name: string
  run: (context: LoopContext) => Promise<void>
}

async function superviseLoop(
  definition: LoopDefinition,
  signal: AbortSignal
): Promise<void> {
  let consecutiveFailures = 0
  const context: LoopContext = {
    signal,
    markProgress: () => {
      consecutiveFailures = 0
    },
  }

  while (!signal.aborted) {
    try {
      await definition.run(context)
      if (signal.aborted) return
      consecutiveFailures += 1
      log.warn("A pipeline loop returned before shutdown and is restarting", {
        loop: definition.name,
      })
    } catch (error) {
      if (signal.aborted) return
      consecutiveFailures += 1
      log.error("A pipeline loop crashed and is restarting", {
        loop: definition.name,
        consecutiveFailures,
        error,
      })
    }
    await delay(backoffDelayMs(consecutiveFailures, RESTART_BACKOFF), signal)
  }
}

export async function superviseLoops(
  definitions: readonly LoopDefinition[],
  signal: AbortSignal
): Promise<void> {
  await Promise.all(
    definitions.map((definition) => superviseLoop(definition, signal))
  )
}
