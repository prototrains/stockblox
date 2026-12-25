import path from "node:path"

import type { TokenBucketConfig } from "@server/core/rate-limit/token-bucket"

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const

export type LogLevel = (typeof LOG_LEVELS)[number]

const SERVICE_ROLES = ["api", "pipeline", "publisher"] as const

const SERVER_ROOT = path.resolve(import.meta.dir, "..")

const TRAILING_SLASHES = /\/+$/

const MAX_PORT = 65_535

function envValue(name: string): string | null {
  const raw = Bun.env[name]?.trim()
  return raw !== undefined && raw.length > 0 ? raw : null
}

function envBoolean(name: string, fallback: boolean): boolean {
  const raw = envValue(name)
  if (raw === null) return fallback
  const normalized = raw.toLowerCase()
  return normalized === "1" || normalized === "true" || normalized === "yes"
}

function envInteger(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number = Number.MAX_SAFE_INTEGER
): number {
  const raw = envValue(name)
  if (raw === null) return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(
      `${name} must be an integer between ${minimum} and ${maximum}, got "${raw}"`
    )
  }
  return parsed
}

function envChoice<Choice extends string>(
  name: string,
  choices: readonly Choice[],
  fallback: Choice
): Choice {
  const raw = envValue(name)
  if (raw === null) return fallback
  const normalized = raw.toLowerCase()
  const match = choices.find((choice) => choice === normalized)
  if (match === undefined) {
    throw new Error(
      `${name} must be one of ${choices.join(", ")}, got "${raw}"`
    )
  }
  return match
}

function envServerPath(name: string, fallback: string): string {
  return path.resolve(SERVER_ROOT, envValue(name) ?? fallback)
}

function parseHttpUrl(name: string, raw: string): URL {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error(`${name} must be a valid URL, got "${raw}"`)
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${name} must be an http(s) URL, got "${raw}"`)
  }
  return parsed
}

function baseUrlFrom(name: string, raw: string): string {
  return parseHttpUrl(name, raw).href.replace(TRAILING_SLASHES, "")
}

function readDatabaseUrl(): string {
  const raw = envValue("DATABASE_URL")
  if (raw === null) {
    throw new Error(
      "DATABASE_URL is required. Set it in the root .env file, e.g. postgres://user:pass@localhost:5432/stockblox"
    )
  }
  let protocol: string
  try {
    protocol = new URL(raw).protocol
  } catch {
    throw new Error("DATABASE_URL must be a valid postgres:// URL")
  }
  if (protocol !== "postgres:" && protocol !== "postgresql:") {
    throw new Error(
      `DATABASE_URL must be a postgres:// URL, got protocol "${protocol}"`
    )
  }
  return raw
}

function readClerkSecretKey(): string {
  const key = envValue("CLERK_SECRET_KEY")
  if (key === null) {
    throw new Error(
      "CLERK_SECRET_KEY is required: the application is behind authentication. " +
        "Set it in the root .env file."
    )
  }
  if (!key.startsWith("sk_")) {
    throw new Error(
      'CLERK_SECRET_KEY does not look like a Clerk secret key (expected an "sk_" prefix).'
    )
  }
  return key
}

function readHostedDatabaseUrl(): URL | null {
  const raw = envValue("HOSTED_DATABASE_URL")
  if (raw === null) return null
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error("HOSTED_DATABASE_URL must be a valid postgres:// URL")
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("HOSTED_DATABASE_URL must be a postgres:// URL")
  }
  return parsed
}

function readModels(): readonly string[] {
  const models = (envValue("YUNWU_MODEL") ?? "claude-opus-5")
    .split(",")
    .map((model) => model.trim())
    .filter((model) => model.length > 0)
  if (models.length === 0) {
    throw new Error("YUNWU_MODEL must name at least one model")
  }
  return models
}

interface ObjectStoreConfig {
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  publicBaseUrl: string
}

function readObjectStore(): ObjectStoreConfig | null {
  const endpoint = envValue("R2_ENDPOINT")
  const accessKeyId = envValue("R2_ACCESS_KEY_ID")
  const secretAccessKey = envValue("R2_SECRET_ACCESS_KEY")
  const bucket = envValue("R2_BUCKET")
  const publicBaseUrl = envValue("R2_PUBLIC_BASE_URL")
  const provided = [
    endpoint,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl,
  ]
  if (provided.every((value) => value === null)) return null
  if (
    endpoint === null ||
    accessKeyId === null ||
    secretAccessKey === null ||
    bucket === null ||
    publicBaseUrl === null
  ) {
    throw new Error(
      "R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET and " +
        "R2_PUBLIC_BASE_URL belong together. Set all of them, or leave all of " +
        "them empty to turn image archiving off."
    )
  }
  return {
    endpoint: parseHttpUrl("R2_ENDPOINT", endpoint).origin,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl: baseUrlFrom("R2_PUBLIC_BASE_URL", publicBaseUrl),
  }
}

const RATE_LIMIT_BUDGETS = {
  ip: { capacity: 300, refillPerSecond: 5 },
  tokenVerification: { capacity: 200, refillPerSecond: 4 },
  user: { capacity: 150, refillPerSecond: 2.5 },
  upload: { capacity: 4, refillPerSecond: 0.05 },
  uploadSitewide: { capacity: 12, refillPerSecond: 0.5 },
  insightsGeneration: { capacity: 12, refillPerSecond: 0.0005 },
  insightsGenerationSitewide: { capacity: 60, refillPerSecond: 0.003 },
  voiceTurn: { capacity: 60, refillPerSecond: 0.001 },
  voiceTurnSitewide: { capacity: 200, refillPerSecond: 0.005 },
  contactRefresh: { capacity: 8, refillPerSecond: 0.05 },
  offerUnlock: { capacity: 6, refillPerSecond: 0.02 },
  offerUnlockPerOffer: { capacity: 40, refillPerSecond: 0.02 },
} as const satisfies Record<string, TokenBucketConfig>

const clientOrigin = parseHttpUrl(
  "CLIENT_ORIGIN",
  envValue("CLIENT_ORIGIN") ?? "http://localhost:5173"
).origin

export const config = {
  port: envInteger("PORT", 3001, 1, MAX_PORT),
  serviceRole: envChoice("SERVICE_ROLE", SERVICE_ROLES, "api"),
  clientOrigin,
  databaseUrl: readDatabaseUrl(),
  databasePoolSize: envInteger("DB_POOL_SIZE", 10, 1),
  hostedDatabaseUrl: readHostedDatabaseUrl(),
  discovery: {
    gameCeiling: envInteger("DISCOVERY_GAME_CEILING", 64_000, 0),
    broadGameCeiling: envInteger("BROAD_DISCOVERY_GAME_CEILING", 30_000, 0),
  },
  robloSecurity: envValue("ROBLOSECURITY"),
  objectStore: readObjectStore(),
  logLevel: envChoice("LOG_LEVEL", LOG_LEVELS, "info"),
  logDirectory: envServerPath("LOG_DIR", "db/logs"),
  logRetentionDays: envInteger("LOG_RETENTION_DAYS", 14, 1),
  trustProxy: envBoolean("TRUST_PROXY", false),
  rateLimits: RATE_LIMIT_BUDGETS,
  clerk: {
    secretKey: readClerkSecretKey(),
    jwtKey: envValue("CLERK_JWT_KEY"),
    authorizedParties: [clientOrigin],
  },
  insights: {
    webContext: envBoolean("AI_WEB_CONTEXT", true),
  },
  braveSearchApiKey: envValue("BRAVE_SEARCH_API_KEY"),
  linkupApiKey: envValue("LINKUP_API_KEY"),
  firecrawlApiKey: envValue("FIRECRAWL_API_KEY"),
  voice: {
    transcriptionApiKey: envValue("AVALON_API_KEY"),
    speechApiKey: envValue("ELEVENLABS_API_KEY"),
    speechVoiceId: envValue("ELEVENLABS_VOICE_ID") ?? "EXAVITQu4vr4xnSDxMaL",
  },
  llm: {
    apiKey: envValue("YUNWU_API_KEY"),
    baseUrl: baseUrlFrom(
      "YUNWU_API_BASE_URL",
      envValue("YUNWU_API_BASE_URL") ?? "https://yunwu.ai/v1"
    ),
    models: readModels(),
    disableThinking: envBoolean("YUNWU_DISABLE_THINKING", false),
  },
} as const
