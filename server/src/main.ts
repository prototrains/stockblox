import { app } from "@server/api/app"
import { MAX_REQUEST_BODY_BYTES } from "@server/api/request-guard"
import { config } from "@server/config"
import { closeLogger, createLogger, logFatalSync } from "@server/core/logger"
import { closeDatabase, runMigrations } from "@server/db"
import { bindRobloxShutdownSignal } from "@server/roblox/client"

const log = createLogger("server")

const robloxShutdown = new AbortController()
bindRobloxShutdownSignal(robloxShutdown.signal)

await runMigrations()
log.info("Database ready")

app.listen({
  port: config.port,
  hostname: "0.0.0.0",
  maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
})
log.info(`HTTP API listening on http://localhost:${config.port}`)

let shuttingDown = false

async function shutdown(signal: string, exitCode: number): Promise<void> {
  if (shuttingDown) return
  shuttingDown = true
  log.info(`Received ${signal}, shutting down`)
  robloxShutdown.abort()
  await app.stop()
  await closeDatabase()
  log.info("Shutdown complete")
  await closeLogger()
  process.exit(exitCode)
}

process.on("SIGINT", () => void shutdown("SIGINT", 0))
process.on("SIGTERM", () => void shutdown("SIGTERM", 0))
process.on("uncaughtException", (error) => {
  logFatalSync("server", "Uncaught exception, shutting down", { error })
  void shutdown("uncaughtException", 1)
})
process.on("unhandledRejection", (reason) => {
  log.error("Unhandled promise rejection", { error: reason })
})
