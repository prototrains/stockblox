import path from "node:path"

import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"

import { config } from "@server/config"
import { MINUTE_MS, SECOND_MS } from "@shared/time"

const MIGRATIONS_FOLDER = path.resolve(import.meta.dir, "../../drizzle")

const INT8_OID = 20

const NO_STATEMENT_TIMEOUT = 0
const API_STATEMENT_TIMEOUT = 30 * SECOND_MS
const API_IDLE_IN_TRANSACTION_TIMEOUT = 10 * SECOND_MS
const PIPELINE_IDLE_IN_TRANSACTION_TIMEOUT = MINUTE_MS

const int8AsNumber = {
  to: INT8_OID,
  from: [INT8_OID],
  parse: Number,
  serialize: String,
}

const runningOnApiRole = config.serviceRole === "api"

const sslMode = new URL(config.databaseUrl).searchParams.get("sslmode")
const tlsOptions =
  sslMode === null || sslMode === "disable"
    ? {}
    : { ssl: "verify-full" as const }

const client = postgres(config.databaseUrl, {
  ...tlsOptions,
  max: config.databasePoolSize,
  idle_timeout: 30,
  connect_timeout: 10,
  onnotice: () => {},
  types: { bigint: int8AsNumber },
  connection: {
    application_name: `stockblox-${config.serviceRole}`,
    statement_timeout: runningOnApiRole
      ? API_STATEMENT_TIMEOUT
      : NO_STATEMENT_TIMEOUT,
    idle_in_transaction_session_timeout: runningOnApiRole
      ? API_IDLE_IN_TRANSACTION_TIMEOUT
      : PIPELINE_IDLE_IN_TRANSACTION_TIMEOUT,
  },
})

export const db = drizzle({ client, casing: "snake_case" })

export async function runMigrations(): Promise<void> {
  const migrationClient = postgres(config.databaseUrl, {
    ...tlsOptions,
    max: 1,
    connection: {
      application_name: "stockblox-migrate",
      statement_timeout: NO_STATEMENT_TIMEOUT,
    },
  })
  try {
    await migrate(drizzle({ client: migrationClient, casing: "snake_case" }), {
      migrationsFolder: MIGRATIONS_FOLDER,
    })
  } finally {
    await migrationClient.end()
  }
}

export async function closeDatabase(): Promise<void> {
  await client.end({ timeout: 5 })
}
