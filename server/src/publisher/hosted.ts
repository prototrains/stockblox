import { Resolver } from "node:dns/promises"

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js"
import postgres from "postgres"

import { MINUTE_MS } from "@shared/time"

const PUBLIC_RESOLVERS = ["1.1.1.1", "8.8.8.8"]
const DEFAULT_POSTGRES_PORT = 5432
const CONNECT_TIMEOUT_SECONDS = 30
const STATEMENT_TIMEOUT_MS = 10 * MINUTE_MS
const RUN_TIMEOUT_MS = 45 * MINUTE_MS

export type HostedDatabase = PostgresJsDatabase

async function resolveHostList(hostname: string): Promise<string> {
  const resolver = new Resolver()
  resolver.setServers(PUBLIC_RESOLVERS)
  const addresses = await resolver.resolve4(hostname)
  return addresses.join(",")
}

function rejectWhenStopped(shutdownSignal: AbortSignal): Promise<never> {
  const signal = AbortSignal.any([
    shutdownSignal,
    AbortSignal.timeout(RUN_TIMEOUT_MS),
  ])
  const { promise, reject } = Promise.withResolvers<never>()
  const stop = (): void => {
    reject(new Error("The publishing run was stopped before it finished"))
  }
  if (signal.aborted) stop()
  signal.addEventListener("abort", stop, { once: true })
  return promise
}

export async function withHostedDatabase(
  url: URL,
  shutdownSignal: AbortSignal,
  work: (hosted: HostedDatabase) => Promise<void>
): Promise<void> {
  const client = postgres({
    host: await resolveHostList(url.hostname),
    port: url.port.length > 0 ? Number(url.port) : DEFAULT_POSTGRES_PORT,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: { servername: url.hostname, rejectUnauthorized: true },
    max: 1,
    connect_timeout: CONNECT_TIMEOUT_SECONDS,
    onnotice: () => {},
    connection: {
      application_name: "stockblox-publisher",
      statement_timeout: STATEMENT_TIMEOUT_MS,
    },
  })
  try {
    await Promise.race([
      work(drizzle({ client, casing: "snake_case" })),
      rejectWhenStopped(shutdownSignal),
    ])
  } finally {
    await client.end({ timeout: 5 })
  }
}
