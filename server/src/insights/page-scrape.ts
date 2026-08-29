import { config } from "@server/config"
import { isRecord } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { SECOND_MS } from "@shared/time"

const log = createLogger("page-scrape")

const FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v2/scrape"
const SCRAPE_TIMEOUT_MS = 25 * SECOND_MS
const MAX_SCRAPED_CHARS = 4000
const PREFERRED_HOST_PATTERN = /fandom|wiki|rowatcher|romonitor|reddit|steamdb/i

export interface ScrapedPage {
  url: string
  content: string
}

export function pageScrapeEnabled(): boolean {
  return config.firecrawlApiKey !== null
}

export function bestUrlToScrape(urls: readonly string[]): string | null {
  const preferred = urls.find((url) => PREFERRED_HOST_PATTERN.test(url))
  return preferred ?? urls[0] ?? null
}

function clampContent(markdown: string): string {
  const collapsed = markdown.replaceAll(/\n{3,}/g, "\n\n").trim()
  if (collapsed.length <= MAX_SCRAPED_CHARS) return collapsed
  return `${collapsed.slice(0, MAX_SCRAPED_CHARS)}...`
}

function markdownFrom(payload: unknown): string {
  if (!isRecord(payload)) return ""
  const data = payload["data"]
  if (!isRecord(data)) return ""
  const markdown = data["markdown"]
  return typeof markdown === "string" ? markdown : ""
}

export async function scrapePage(
  url: string,
  signal: AbortSignal
): Promise<ScrapedPage | null> {
  const apiKey = config.firecrawlApiKey
  if (apiKey === null) return null

  try {
    const response = await fetch(FIRECRAWL_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        url,
        formats: ["markdown"],
        onlyMainContent: true,
      }),
      signal: AbortSignal.any([AbortSignal.timeout(SCRAPE_TIMEOUT_MS), signal]),
    })
    if (!response.ok) {
      log.warn("Firecrawl returned a non-OK status", {
        status: response.status,
        url,
      })
      return null
    }
    const content = clampContent(markdownFrom(await response.json()))
    if (content.length === 0) return null
    return { url, content }
  } catch (error) {
    if (signal.aborted) return null
    log.warn("A Firecrawl scrape failed", { error, url })
    return null
  }
}
