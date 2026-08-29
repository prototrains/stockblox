import { config } from "@server/config"
import { TtlCache } from "@server/core/cache"
import { delay } from "@server/core/delay"
import { isRecord, readString } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { HOUR_MS, MINUTE_MS, SECOND_MS } from "@shared/time"

const log = createLogger("web-search")

const REQUEST_TIMEOUT_MS = 10 * SECOND_MS
const QUERY_DELAY_MS = 1600
const FALLBACK_ENDPOINT_DELAY_MS = 600
const MAX_RESULTS_PER_QUERY = 5
const MAX_SNIPPET_LENGTH = 320
const CACHE_TTL_MS = 6 * HOUR_MS
const CACHE_CAPACITY = 800
const BLOCK_COOLDOWN_MS = 10 * MINUTE_MS
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"

const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search"
const LINKUP_ENDPOINT = "https://api.linkup.so/v1/search"
const DUCKDUCKGO_HTML_ENDPOINT = "https://html.duckduckgo.com/html/"
const DUCKDUCKGO_LITE_ENDPOINT = "https://lite.duckduckgo.com/lite/"

const HTML_RESULT_PATTERN =
  /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi
const LITE_RESULT_PATTERN =
  /<a[^>]*href="([^"]*)"[^>]*class=['"]result-link['"][^>]*>([\s\S]*?)<\/a>[\s\S]*?<td[^>]*class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/gi
const REDIRECT_TARGET_PATTERN = /[?&]uddg=([^&]+)/
const TAG_PATTERN = /<[^>]+>/g
const WHITESPACE_PATTERN = /\s+/g
const TITLE_NOISE_PATTERN = /\[[^\]]*\]/g
const TITLE_ALLOWED_PATTERN = /[^\p{L}\p{N}'!&:\- ]/gu

interface WebSearchResult {
  title: string
  url: string
  snippet: string
}

export interface WebSearchFinding {
  query: string
  results: WebSearchResult[]
}

interface EndpointAttempt {
  results: WebSearchResult[]
  blocked: boolean
}

const queryCache = new TtlCache<string, WebSearchResult[]>({
  ttlMs: CACHE_TTL_MS,
  capacity: CACHE_CAPACITY,
})

let blockedUntilMs = 0

export function webSearchEnabled(): boolean {
  return config.insights.webContext
}

export function sanitizeGameTitleForSearch(title: string): string {
  return title
    .replaceAll(TITLE_NOISE_PATTERN, " ")
    .replaceAll(TITLE_ALLOWED_PATTERN, " ")
    .replaceAll(WHITESPACE_PATTERN, " ")
    .trim()
}

function decodeHtmlEntities(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("&nbsp;", " ")
}

function stripTags(value: string): string {
  return decodeHtmlEntities(
    value.replaceAll(TAG_PATTERN, " ").replaceAll(WHITESPACE_PATTERN, " ")
  ).trim()
}

function resolveResultUrl(rawHref: string): string {
  const decoded = decodeHtmlEntities(rawHref)
  const redirectTarget = REDIRECT_TARGET_PATTERN.exec(decoded)?.[1]
  if (redirectTarget !== undefined) {
    try {
      return decodeURIComponent(redirectTarget)
    } catch {
      return decoded
    }
  }
  if (decoded.startsWith("//")) return `https:${decoded}`
  return decoded
}

function clampSnippet(snippet: string): string {
  if (snippet.length <= MAX_SNIPPET_LENGTH) return snippet
  return `${snippet.slice(0, MAX_SNIPPET_LENGTH - 3)}...`
}

function collectResult(
  results: WebSearchResult[],
  title: string,
  url: string,
  snippet: string
): void {
  if (title.length === 0 && snippet.length === 0) return
  results.push({ title, url, snippet: clampSnippet(snippet) })
}

function parseScrapedResults(html: string, pattern: RegExp): WebSearchResult[] {
  const results: WebSearchResult[] = []
  for (const match of html.matchAll(pattern)) {
    collectResult(
      results,
      stripTags(match[2] ?? ""),
      resolveResultUrl(match[1] ?? ""),
      stripTags(match[3] ?? "")
    )
    if (results.length >= MAX_RESULTS_PER_QUERY) break
  }
  return results
}

function looksBlocked(status: number, html: string): boolean {
  if (status === 202 || status === 403 || status === 429) return true
  return html.includes("anomaly-modal") || html.includes("challenge-form")
}

function requestSignal(signal: AbortSignal): AbortSignal {
  return AbortSignal.any([AbortSignal.timeout(REQUEST_TIMEOUT_MS), signal])
}

async function fetchScrapedEndpoint(
  endpoint: string,
  query: string,
  pattern: RegExp,
  signal: AbortSignal
): Promise<EndpointAttempt> {
  try {
    const response = await fetch(`${endpoint}?q=${encodeURIComponent(query)}`, {
      method: "GET",
      headers: {
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en-US,en;q=0.9",
        "user-agent": BROWSER_USER_AGENT,
      },
      signal: requestSignal(signal),
    })
    const html = await response.text()
    if (looksBlocked(response.status, html)) {
      return { results: [], blocked: true }
    }
    if (!response.ok) {
      log.warn("A search endpoint returned a non-OK status", {
        status: response.status,
        endpoint,
      })
      return { results: [], blocked: false }
    }
    return { results: parseScrapedResults(html, pattern), blocked: false }
  } catch (error) {
    log.warn("A search request failed", { endpoint, error })
    return { results: [], blocked: false }
  }
}

function braveResultsFrom(payload: unknown): WebSearchResult[] {
  if (!isRecord(payload)) return []
  const web = payload["web"]
  if (!isRecord(web)) return []
  const entries = web["results"]
  if (!Array.isArray(entries)) return []
  const results: WebSearchResult[] = []
  for (const entry of entries) {
    if (!isRecord(entry)) continue
    const description = entry["description"]
    collectResult(
      results,
      readString(entry["title"]) ?? "",
      readString(entry["url"]) ?? "",
      typeof description === "string" ? stripTags(description) : ""
    )
    if (results.length >= MAX_RESULTS_PER_QUERY) break
  }
  return results
}

async function fetchBraveResults(
  query: string,
  apiKey: string,
  signal: AbortSignal
): Promise<EndpointAttempt> {
  const url =
    `${BRAVE_ENDPOINT}?q=${encodeURIComponent(query)}` +
    `&count=${MAX_RESULTS_PER_QUERY}`
  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        "x-subscription-token": apiKey,
      },
      signal: requestSignal(signal),
    })
    if (response.status === 429) return { results: [], blocked: true }
    if (!response.ok) {
      log.warn("Brave search returned a non-OK status", {
        status: response.status,
      })
      return { results: [], blocked: false }
    }
    return {
      results: braveResultsFrom(await response.json()),
      blocked: false,
    }
  } catch (error) {
    log.warn("A Brave search request failed", { error })
    return { results: [], blocked: false }
  }
}

function linkupResultsFrom(payload: unknown): WebSearchResult[] {
  if (!isRecord(payload)) return []
  const entries = payload["results"]
  if (!Array.isArray(entries)) return []
  const results: WebSearchResult[] = []
  for (const entry of entries) {
    if (!isRecord(entry)) continue
    const url = typeof entry["url"] === "string" ? entry["url"] : ""
    const title = typeof entry["name"] === "string" ? entry["name"] : ""
    const content = typeof entry["content"] === "string" ? entry["content"] : ""
    if (url.length === 0 || title.length === 0) continue
    collectResult(results, title, url, content)
    if (results.length >= MAX_RESULTS_PER_QUERY) break
  }
  return results
}

async function fetchLinkupResults(
  query: string,
  apiKey: string,
  signal: AbortSignal
): Promise<EndpointAttempt> {
  try {
    const response = await fetch(LINKUP_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        q: query,
        depth: "standard",
        outputType: "searchResults",
      }),
      signal: requestSignal(signal),
    })
    if (response.status === 429) return { results: [], blocked: true }
    if (!response.ok) {
      log.warn("Linkup search returned a non-OK status", {
        status: response.status,
      })
      return { results: [], blocked: false }
    }
    return {
      results: linkupResultsFrom(await response.json()),
      blocked: false,
    }
  } catch (error) {
    log.warn("A Linkup search request failed", { error })
    return { results: [], blocked: false }
  }
}

async function searchAcrossProviders(
  query: string,
  signal: AbortSignal
): Promise<EndpointAttempt> {
  const linkupApiKey = config.linkupApiKey
  if (linkupApiKey !== null) {
    const linkup = await fetchLinkupResults(query, linkupApiKey, signal)
    if (linkup.results.length > 0 || linkup.blocked) return linkup
  }

  const braveApiKey = config.braveSearchApiKey
  if (braveApiKey !== null) {
    const brave = await fetchBraveResults(query, braveApiKey, signal)
    if (brave.results.length > 0 || brave.blocked) return brave
  }

  const html = await fetchScrapedEndpoint(
    DUCKDUCKGO_HTML_ENDPOINT,
    query,
    HTML_RESULT_PATTERN,
    signal
  )
  if (html.results.length > 0) return html

  await delay(FALLBACK_ENDPOINT_DELAY_MS, signal)
  const lite = await fetchScrapedEndpoint(
    DUCKDUCKGO_LITE_ENDPOINT,
    query,
    LITE_RESULT_PATTERN,
    signal
  )
  return { results: lite.results, blocked: html.blocked || lite.blocked }
}

async function runOneSearch(
  query: string,
  signal: AbortSignal
): Promise<WebSearchResult[]> {
  if (Date.now() < blockedUntilMs) return []

  const attempt = await searchAcrossProviders(query, signal)
  if (signal.aborted) return []

  if (attempt.results.length === 0 && attempt.blocked) {
    blockedUntilMs = Date.now() + BLOCK_COOLDOWN_MS
    log.warn("A search provider is rate-limiting; backing off", {
      cooldownMinutes: BLOCK_COOLDOWN_MS / MINUTE_MS,
    })
    return []
  }

  queryCache.set(query, attempt.results)
  return attempt.results
}

export async function runSearchBatch(
  queries: readonly string[],
  signal: AbortSignal
): Promise<WebSearchFinding[]> {
  const findings: WebSearchFinding[] = []
  let pacingNeeded = false

  for (const rawQuery of queries) {
    const query = rawQuery.trim()
    if (query.length === 0) continue
    if (signal.aborted) break

    const cached = queryCache.get(query)
    if (cached !== undefined) {
      findings.push({ query, results: cached })
      continue
    }
    if (pacingNeeded) {
      await delay(QUERY_DELAY_MS, signal)
      if (signal.aborted) break
    }
    findings.push({ query, results: await runOneSearch(query, signal) })
    pacingNeeded = true
  }

  return findings
}
