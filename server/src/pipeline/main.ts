import { delay } from "@server/core/delay"
import { closeLogger, createLogger, logFatalSync } from "@server/core/logger"
import { closeDatabase, db } from "@server/db"
import { games } from "@server/db/schema/games"
import { pipelineLoops } from "@server/pipeline/scheduler"
import { seedPipelineStats } from "@server/pipeline/stats"
import { seedKeywordsIfEmpty } from "@server/pipeline/store/keywords"
import { superviseLoops } from "@server/pipeline/supervisor"
import { bindRobloxShutdownSignal } from "@server/roblox/client"
import { SECOND_MS } from "@shared/time"

const log = createLogger("pipeline-main")

const SCHEMA_RETRY_DELAY_MS = 3 * SECOND_MS

const shutdown = new AbortController()

process.on("SIGINT", () => shutdown.abort())
process.on("SIGTERM", () => shutdown.abort())
process.on("uncaughtException", (error: unknown) => {
  logFatalSync("pipeline-main", "Uncaught exception, shutting down", { error })
  process.exit(1)
})
process.on("unhandledRejection", (error: unknown) => {
  log.error("Unhandled promise rejection", { error })
})

async function waitForSchema(): Promise<void> {
  let ready = false
  while (!ready && !shutdown.signal.aborted) {
    try {
      await db.select({ universeId: games.universeId }).from(games).limit(1)
      ready = true
    } catch (error) {
      log.warn("The database schema is not ready yet; retrying", { error })
      await delay(SCHEMA_RETRY_DELAY_MS, shutdown.signal)
    }
  }
}

async function boot(): Promise<void> {
  bindRobloxShutdownSignal(shutdown.signal)
  await waitForSchema()
  if (shutdown.signal.aborted) return

  const seeded = await seedKeywordsIfEmpty()
  if (seeded > 0) {
    log.info("Seeded the keyword bank with starter terms", { seeded })
  }

  const seedStartedAt = Date.now()
  await seedPipelineStats()
  log.info("Pipeline stats seeded from table counts", {
    durationMs: Date.now() - seedStartedAt,
  })

  await superviseLoops(pipelineLoops(), shutdown.signal)
}

try {
  await boot()
  log.info("The pipeline has shut down")
} catch (error) {
  log.error("The pipeline crashed", { error })
  process.exitCode = 1
} finally {
  await closeDatabase()
  await closeLogger()
  process.exit(process.exitCode ?? 0)
}
