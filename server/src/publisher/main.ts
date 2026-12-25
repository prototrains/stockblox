import { config } from "@server/config"
import { delay } from "@server/core/delay"
import { closeLogger, createLogger, logFatalSync } from "@server/core/logger"
import { closeDatabase } from "@server/db"
import { runPublish } from "@server/publisher/run"
import { HOUR_MS, MINUTE_MS, utcHourStart } from "@shared/time"

const log = createLogger("publisher-main")

const MINUTES_PAST_HOUR_MS = 10 * MINUTE_MS

const shutdown = new AbortController()

process.on("SIGINT", () => shutdown.abort())
process.on("SIGTERM", () => shutdown.abort())
process.on("uncaughtException", (error: unknown) => {
  logFatalSync("publisher-main", "Uncaught exception, shutting down", { error })
  process.exit(1)
})
process.on("unhandledRejection", (error: unknown) => {
  log.error("Unhandled promise rejection", { error })
})

function nextRunAt(now: number): number {
  return utcHourStart(now) + HOUR_MS + MINUTES_PAST_HOUR_MS
}

async function publishHourly(hostedUrl: URL): Promise<void> {
  while (!shutdown.signal.aborted) {
    try {
      await runPublish(hostedUrl, shutdown.signal)
    } catch (error) {
      if (shutdown.signal.aborted) return
      log.error("Publishing failed; retrying next hour", { error })
    }
    await delay(nextRunAt(Date.now()) - Date.now(), shutdown.signal)
  }
}

if (config.hostedDatabaseUrl === null) {
  log.error("HOSTED_DATABASE_URL is not set, so there is nowhere to publish")
  process.exitCode = 1
} else {
  await publishHourly(config.hostedDatabaseUrl)
  log.info("The publisher has shut down")
}
await closeDatabase()
await closeLogger()
process.exit(process.exitCode ?? 0)
