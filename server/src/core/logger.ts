import { appendFileSync, mkdirSync, openSync } from "node:fs"
import { readdir, rm } from "node:fs/promises"
import path from "node:path"

import type { FileSink } from "bun"
import { DrizzleQueryError } from "drizzle-orm"

import { config, type LogLevel } from "@server/config"
import { DAY_MS, epochMsFromDayKey } from "@shared/time"

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

const ESCAPE = "\u001B"
const RESET = `${ESCAPE}[0m`
const DIM = `${ESCAPE}[2m`

const LEVEL_COLOR: Record<LogLevel, string> = {
  debug: `${ESCAPE}[90m`,
  info: `${ESCAPE}[36m`,
  warn: `${ESCAPE}[33m`,
  error: `${ESCAPE}[31m`,
}

const SENSITIVE_KEY =
  /authorization|cookie|password|secret|token|roblosecurity|apikey/i
const REDACTED = "[redacted]"
const LOG_FILE_PATTERN = /-(\d{4}-\d{2}-\d{2})\.ndjson$/

const ISO_DAY_KEY_LENGTH = 10
const ISO_CLOCK_START = 11
const ISO_CLOCK_END = 23

const MAX_LOGGED_QUERY_CHARS = 500

const FLUSH_INTERVAL_MS = 250
const SINK_HIGH_WATER_MARK = 65_536

const consoleThreshold = LEVEL_RANK[config.logLevel]

type LogContext = Record<string, unknown>

interface LogRecord extends LogContext {
  time: string
  level: LogLevel
  scope: string
  message: string
}

interface Logger {
  debug(message: string, detail?: unknown): void
  info(message: string, detail?: unknown): void
  warn(message: string, detail?: unknown): void
  error(message: string, detail?: unknown): void
}

function loggableMessage(value: Error): string {
  if (!(value instanceof DrizzleQueryError)) return value.message
  return `Failed query: ${value.query.slice(0, MAX_LOGGED_QUERY_CHARS)}`
}

function serializeError(value: Error): LogContext {
  const message = loggableMessage(value)
  const serialized: LogContext = { name: value.name, message }
  if (typeof value.stack === "string") {
    serialized["stack"] = value.stack.replace(value.message, () => message)
  }
  if ("code" in value) {
    const code: unknown = value.code
    if (typeof code === "string" || typeof code === "number") {
      serialized["code"] = code
    }
  }
  if (value.cause !== undefined && value.cause !== null) {
    serialized["cause"] =
      value.cause instanceof Error ? serializeError(value.cause) : value.cause
  }
  return serialized
}

function contextFrom(detail: unknown): LogContext | undefined {
  if (detail === undefined || detail === null) return undefined
  if (detail instanceof Error) return { error: serializeError(detail) }
  if (Array.isArray(detail)) return { detail }
  if (typeof detail !== "object") return { detail }
  const normalized: LogContext = {}
  for (const [key, value] of Object.entries(detail)) {
    normalized[key] = value instanceof Error ? serializeError(value) : value
  }
  return Object.keys(normalized).length > 0 ? normalized : undefined
}

function redactReplacer(key: string, value: unknown): unknown {
  if (key.length > 0 && SENSITIVE_KEY.test(key)) return REDACTED
  return value
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value, redactReplacer) ?? "null"
  } catch {
    return `"[unserializable]"`
  }
}

function formatContextValue(value: unknown): string {
  if (typeof value === "string") {
    return value.length > 0 && !/[\s"\\=]/.test(value)
      ? value
      : JSON.stringify(value)
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return String(value)
  }
  return safeStringify(value)
}

function formatContextPairs(context: LogContext, prefix: string): string[] {
  const pairs: string[] = []
  for (const [key, value] of Object.entries(context)) {
    if (value === undefined) continue
    const label = prefix.length > 0 ? `${prefix}.${key}` : key
    if (SENSITIVE_KEY.test(key)) {
      pairs.push(`${label}=${REDACTED}`)
      continue
    }
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      pairs.push(...formatContextPairs(value as LogContext, label))
      continue
    }
    pairs.push(`${label}=${formatContextValue(value)}`)
  }
  return pairs
}

function logFilePath(dayKey: string): string {
  return path.join(
    config.logDirectory,
    `${config.serviceRole}-${dayKey}.ndjson`
  )
}

let sink: FileSink | null = null
let sinkDayKey = ""
let flushTimer: ReturnType<typeof setTimeout> | null = null

function ignoreSinkOutcome(outcome: number | Promise<number>): void {
  if (typeof outcome !== "number") void outcome.catch(() => undefined)
}

async function removeExpiredLogFiles(): Promise<void> {
  const cutoff = Date.now() - config.logRetentionDays * DAY_MS
  let entries: string[]
  try {
    entries = await readdir(config.logDirectory)
  } catch {
    return
  }
  for (const entry of entries) {
    const [, dayKey] = LOG_FILE_PATTERN.exec(entry) ?? []
    if (dayKey === undefined) continue
    const stamped = epochMsFromDayKey(dayKey)
    if (stamped === null || stamped >= cutoff) continue
    try {
      await rm(path.join(config.logDirectory, entry), { force: true })
    } catch {
      return
    }
  }
}

function openSink(dayKey: string): FileSink | null {
  try {
    mkdirSync(config.logDirectory, { recursive: true })
    const descriptor = openSync(logFilePath(dayKey), "a")
    return Bun.file(descriptor).writer({ highWaterMark: SINK_HIGH_WATER_MARK })
  } catch {
    return null
  }
}

function activeSink(dayKey: string): FileSink | null {
  if (sink !== null && dayKey === sinkDayKey) return sink
  if (sink !== null) ignoreSinkOutcome(sink.end())
  sinkDayKey = dayKey
  sink = openSink(dayKey)
  void removeExpiredLogFiles()
  return sink
}

function clearFlushTimer(): void {
  if (flushTimer === null) return
  clearTimeout(flushTimer)
  flushTimer = null
}

function flushSink(): void {
  clearFlushTimer()
  if (sink !== null) ignoreSinkOutcome(sink.flush())
}

function scheduleFlush(): void {
  if (flushTimer !== null) return
  flushTimer = setTimeout(flushSink, FLUSH_INTERVAL_MS)
  flushTimer.unref()
}

function appendRecord(record: LogRecord): void {
  const writer = activeSink(record.time.slice(0, ISO_DAY_KEY_LENGTH))
  if (writer === null) return
  ignoreSinkOutcome(writer.write(`${safeStringify(record)}\n`))
  if (record.level === "error") flushSink()
  else scheduleFlush()
}

function writeToConsole(
  record: LogRecord,
  context: LogContext | undefined
): void {
  const stamp = record.time.slice(ISO_CLOCK_START, ISO_CLOCK_END)
  const level = record.level
  const badge = `${LEVEL_COLOR[level]}${level.toUpperCase().padEnd(5)}${RESET}`
  const head = `${DIM}${stamp}${RESET} ${badge} ${DIM}[${record.scope}]${RESET}`
  const write =
    level === "warn" || level === "error" ? console.error : console.log

  if (context === undefined) {
    write(`${head} ${record.message}`)
    return
  }
  const { error, ...rest } = context
  const pairs = formatContextPairs(rest, "")
  const restLine = pairs.length > 0 ? ` ${DIM}${pairs.join(" ")}${RESET}` : ""
  write(`${head} ${record.message}${restLine}`)
  if (error === undefined) return
  const stack =
    typeof error === "object" && error !== null && "stack" in error
      ? error.stack
      : undefined
  const rendered = typeof stack === "string" ? stack : safeStringify(error)
  write(`${DIM}${rendered}${RESET}`)
}

function buildRecord(
  level: LogLevel,
  scope: string,
  message: string,
  context: LogContext | undefined
): LogRecord {
  return {
    time: new Date().toISOString(),
    level,
    scope,
    message,
    ...context,
  }
}

function emit(
  level: LogLevel,
  scope: string,
  message: string,
  detail: unknown
): void {
  const context = contextFrom(detail)
  const record = buildRecord(level, scope, message, context)
  appendRecord(record)
  if (LEVEL_RANK[level] >= consoleThreshold) writeToConsole(record, context)
}

export function createLogger(scope: string): Logger {
  return {
    debug: (message, detail) => emit("debug", scope, message, detail),
    info: (message, detail) => emit("info", scope, message, detail),
    warn: (message, detail) => emit("warn", scope, message, detail),
    error: (message, detail) => emit("error", scope, message, detail),
  }
}

export function logFatalSync(
  scope: string,
  message: string,
  detail: unknown
): void {
  const context = contextFrom(detail)
  const record = buildRecord("error", scope, message, context)
  writeToConsole(record, context)
  try {
    mkdirSync(config.logDirectory, { recursive: true })
    appendFileSync(
      logFilePath(record.time.slice(0, ISO_DAY_KEY_LENGTH)),
      `${safeStringify(record)}\n`
    )
  } catch {
    return
  }
}

export async function closeLogger(): Promise<void> {
  clearFlushTimer()
  const writer = sink
  sink = null
  sinkDayKey = ""
  if (writer === null) return
  await writer.end()
}
