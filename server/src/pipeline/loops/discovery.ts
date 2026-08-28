import { config } from "@server/config"
import { readString } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import type { FrontierKind } from "@server/db/schema/scrape-frontier"
import { recordStat } from "@server/pipeline/stats"
import {
  type DiscoveredGameRecord,
  recordDiscoveredIds,
  upsertDiscoveredGames,
} from "@server/pipeline/store/discovery"
import {
  discardFrontierRows,
  enqueueFrontier,
  type FrontierRow,
  nextFrontierBatch,
  pendingFrontierCount,
  reseedFrontier,
} from "@server/pipeline/store/frontier"
import {
  addKeywords,
  type KeywordSeedLimits,
  keywordSeedTerms,
  recordKeywordYield,
} from "@server/pipeline/store/keywords"
import {
  getAutocompleteSuggestions,
  getGroupGames,
  getOmniRecommendation,
  getSortContent,
  getSorts,
  newSessionId,
  omniSearch,
  searchGroups,
} from "@server/roblox/endpoints"
import type { DiscoveredGame } from "@server/roblox/schemas"

const log = createLogger("scraper")

const FRONTIER_BATCH_SIZE = 80
const OMNI_SEARCH_MAX_PAGES = 20
const CHART_SORTS_MAX_PAGES = 20
const AUTOCOMPLETE_MAX_PREFIX_LENGTH = 16
const AUTOCOMPLETE_EXPANSION_CHARSET = " abcdefghijklmnopqrstuvwxyz0123456789"
const AUTOCOMPLETE_EXPANSIONS_PER_BATCH = 600
const AUTOCOMPLETE_MIN_ENTRIES_TO_EXPAND = 10
const AUTOCOMPLETE_BACKLOG_CAP = 30_000
const GROUP_SEARCH_MAX_PAGES = 15
const GROUP_SEARCH_MIN_KEYWORD_LENGTH = 2
const GROUP_SEARCH_MAX_KEYWORD_LENGTH = 50
const GROUP_GAMES_MAX_PAGES = 10
const GROUP_GAMES_BACKLOG_CAP = 75_000
const MAX_RETRY_DEPTH = 5

const KEYWORD_SEARCH_SEED_LIMITS = {
  unused: 2500,
  topYield: 1500,
  stale: 500,
} satisfies KeywordSeedLimits
const GROUP_SEARCH_SEED_LIMITS = {
  unused: 1000,
  topYield: 1000,
  stale: 250,
} satisfies KeywordSeedLimits
const AUTOCOMPLETE_SEED_LIMITS = {
  unused: 150,
  topYield: 150,
  stale: 0,
} satisfies KeywordSeedLimits

const CHART_COUNTRIES = [
  "US",
  "BR",
  "RU",
  "PH",
  "ID",
  "TH",
  "GB",
  "FR",
  "DE",
  "MX",
  "TR",
  "VN",
  "PL",
  "JP",
  "KR",
  "IN",
  "ES",
  "IT",
  "CA",
  "AU",
  "AR",
  "MY",
  "CO",
  "CL",
  "NL",
  "SE",
  "UA",
  "EG",
  "SA",
  "ALL",
] as const

const CHART_DEVICES = ["Computer", "Phone", "Tablet"] as const

const AUTOCOMPLETE_SEED_PREFIXES = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
  "r",
  "s",
  "t",
  "u",
  "v",
  "w",
  "x",
  "y",
  "z",
] as const

const OMNI_RECOMMENDATION_PAGE_TYPES = [
  "Home",
  "Discover",
  "Charts",
  "GameDetails",
] as const

interface ExpansionBudget {
  remainingRows: number
}

interface DiscoveredBatch {
  universeIds: number[]
  records: DiscoveredGameRecord[]
}

interface FrontierKindResult {
  processed: number
  errors: number
}

type RowOutcome = "done" | "retry"

type FrontierRowProcessor = (row: FrontierRow) => Promise<RowOutcome>

function emptyBatch(): DiscoveredBatch {
  return { universeIds: [], records: [] }
}

function collectDiscovered(
  discovered: readonly DiscoveredGame[],
  into: DiscoveredBatch
): void {
  for (const game of discovered) {
    const universeId = game.universeId
    if (universeId === undefined || universeId <= 0) continue
    into.universeIds.push(universeId)
    const name = readString(game.name)
    if (name === null) continue
    into.records.push({
      universeId,
      rootPlaceId: game.rootPlaceId ?? 0,
      name,
      playing: game.playerCount ?? 0,
      upVotes: game.totalUpVotes ?? 0,
      downVotes: game.totalDownVotes ?? 0,
      description: game.description ?? null,
      creatorId: game.creatorId ?? 0,
      creatorName: game.creatorName ?? "",
      creatorVerified: game.creatorHasVerifiedBadge ?? false,
    })
  }
}

function chartSeeds(): string[] {
  const tokens: string[] = []
  for (const country of CHART_COUNTRIES) {
    for (const device of CHART_DEVICES) {
      tokens.push(`${country}|${device}`)
    }
  }
  return tokens
}

async function seedTokensForKind(kind: FrontierKind): Promise<string[]> {
  switch (kind) {
    case "keyword-search":
      return keywordSeedTerms(KEYWORD_SEARCH_SEED_LIMITS)
    case "chart":
      return chartSeeds()
    case "autocomplete":
      return [
        ...AUTOCOMPLETE_SEED_PREFIXES,
        ...(await keywordSeedTerms(AUTOCOMPLETE_SEED_LIMITS)),
      ]
    case "group-search":
      return (await keywordSeedTerms(GROUP_SEARCH_SEED_LIMITS)).filter(
        (term) =>
          term.length >= GROUP_SEARCH_MIN_KEYWORD_LENGTH &&
          term.length <= GROUP_SEARCH_MAX_KEYWORD_LENGTH
      )
    case "group-games":
      return []
    default: {
      const unhandledKind: never = kind
      throw new Error(`Unhandled frontier kind ${String(unhandledKind)}`)
    }
  }
}

async function processKeywordSearch(row: FrontierRow): Promise<RowOutcome> {
  const sessionId = newSessionId()
  const batch = emptyBatch()
  let pageToken: string | null = null
  let page = 0

  while (page < OMNI_SEARCH_MAX_PAGES) {
    const response = await omniSearch(row.token, sessionId, pageToken)
    if (response === null) {
      if (page > 0) break
      return row.depth < MAX_RETRY_DEPTH ? "retry" : "done"
    }

    const foundBefore = batch.universeIds.length
    for (const group of response.searchResults) {
      collectDiscovered(group.contents ?? [], batch)
    }
    const foundThisPage = batch.universeIds.length - foundBefore

    log.debug(
      `Searching "${row.token}" page ${page + 1}: ${foundThisPage} results`
    )
    page += 1
    pageToken = readString(response.nextPageToken)
    if (foundThisPage === 0 || pageToken === null) break
  }

  await upsertDiscoveredGames(batch.records)
  const discovered = await recordDiscoveredIds(
    batch.universeIds,
    "keyword-search"
  )
  await recordKeywordYield(row.token, batch.universeIds.length, discovered)
  log.info(
    `Searched "${row.token}": ${page} pages, ${batch.universeIds.length} results, ${discovered} new`
  )
  return "done"
}

async function processChartCell(row: FrontierRow): Promise<void> {
  const separatorIndex = row.token.indexOf("|")
  if (separatorIndex === -1) return
  const country = row.token.slice(0, separatorIndex)
  const device = row.token.slice(separatorIndex + 1)

  const sessionId = newSessionId()
  const batch = emptyBatch()
  const sortIds = new Set<string>()
  let sortsPageToken: string | null = null
  let page = 0

  while (page < CHART_SORTS_MAX_PAGES) {
    const response = await getSorts(sessionId, country, device, sortsPageToken)
    if (response === null) break

    for (const sort of response.sorts) {
      const sortId = readString(sort.sortId)
      if (sort.contentType === "Games" && sortId !== null) sortIds.add(sortId)
      collectDiscovered(sort.games ?? [], batch)
    }

    page += 1
    sortsPageToken = readString(response.nextSortsPageToken)
    if (sortsPageToken === null) break
  }

  let discovered = await recordDiscoveredIds(batch.universeIds, "chart")

  for (const sortId of sortIds) {
    const response = await getSortContent(sessionId, sortId, country, device)
    if (response === null) continue
    const collectedBefore = batch.universeIds.length
    collectDiscovered(response.games, batch)
    discovered += await recordDiscoveredIds(
      batch.universeIds.slice(collectedBefore),
      "chart"
    )
  }

  await upsertDiscoveredGames(batch.records)
  log.info(
    `Charted ${country} ${device}: ${sortIds.size} sorts, ${batch.records.length} games, ${discovered} new`
  )
}

async function processAutocompletePrefix(
  row: FrontierRow,
  expansionBudget: ExpansionBudget
): Promise<void> {
  const response = await getAutocompleteSuggestions(row.token)
  if (response === null) return

  const entries = response.entries
  const universeIds: number[] = []
  const harvestedKeywords: string[] = []

  for (const entry of entries) {
    if (entry.universeId !== undefined && entry.universeId > 0) {
      universeIds.push(entry.universeId)
    }
    const searchQuery = readString(entry.searchQuery)
    if (searchQuery !== null) harvestedKeywords.push(searchQuery)
  }

  const harvested = await addKeywords(harvestedKeywords)
  recordStat.keywordsHarvested(harvested)

  const childPrefixes = Array.from(
    AUTOCOMPLETE_EXPANSION_CHARSET,
    (character) => row.token + character
  )
  if (
    entries.length >= AUTOCOMPLETE_MIN_ENTRIES_TO_EXPAND &&
    row.token.length < AUTOCOMPLETE_MAX_PREFIX_LENGTH &&
    expansionBudget.remainingRows >= childPrefixes.length
  ) {
    await enqueueFrontier("autocomplete", childPrefixes, row.depth + 1)
    expansionBudget.remainingRows -= childPrefixes.length
  }

  const discovered = await recordDiscoveredIds(universeIds, "autocomplete")
  log.debug(
    `Autocompleted "${row.token}": ${entries.length} entries, ${discovered} new universes, ${harvested} new keywords`
  )
}

async function processGroupSearch(row: FrontierRow): Promise<void> {
  let cursor: string | null = null
  let page = 0
  const groupIds: number[] = []

  while (page < GROUP_SEARCH_MAX_PAGES) {
    const response = await searchGroups(row.token, cursor)
    if (response === null) break

    for (const entry of response.data) {
      if (entry.id > 0) groupIds.push(entry.id)
    }

    page += 1
    cursor = readString(response.nextPageCursor)
    if (cursor === null) break
  }

  if (groupIds.length > 0) {
    await enqueueFrontier("group-games", groupIds.map(String), row.depth + 1)
  }
  log.debug(
    `Group search "${row.token}": ${groupIds.length} groups queued over ${page} pages`
  )
}

async function processGroupGames(row: FrontierRow): Promise<void> {
  const groupId = Number(row.token)
  if (!Number.isInteger(groupId) || groupId <= 0) return

  let cursor: string | null = null
  let page = 0
  const universeIds: number[] = []

  while (page < GROUP_GAMES_MAX_PAGES) {
    const response = await getGroupGames(groupId, cursor)
    if (response === null) break

    for (const entry of response.data) {
      if (entry.id > 0) universeIds.push(entry.id)
    }

    page += 1
    cursor = readString(response.nextPageCursor)
    if (cursor === null) break
  }

  const discovered = await recordDiscoveredIds(universeIds, "group-games")
  log.debug(
    `Walked group ${groupId}: ${universeIds.length} games, ${discovered} new`
  )
}

async function autocompleteExpansionBudget(): Promise<ExpansionBudget> {
  const headroom =
    AUTOCOMPLETE_BACKLOG_CAP - (await pendingFrontierCount("autocomplete"))
  const perBatchCap =
    AUTOCOMPLETE_EXPANSIONS_PER_BATCH * AUTOCOMPLETE_EXPANSION_CHARSET.length
  return { remainingRows: Math.max(0, Math.min(headroom, perBatchCap)) }
}

async function rowProcessorFor(
  kind: FrontierKind
): Promise<FrontierRowProcessor> {
  switch (kind) {
    case "keyword-search":
      return processKeywordSearch
    case "chart":
      return async (row) => {
        await processChartCell(row)
        return "done"
      }
    case "autocomplete": {
      const expansionBudget = await autocompleteExpansionBudget()
      return async (row) => {
        await processAutocompletePrefix(row, expansionBudget)
        return "done"
      }
    }
    case "group-search":
      return async (row) => {
        await processGroupSearch(row)
        return "done"
      }
    case "group-games":
      return async (row) => {
        await processGroupGames(row)
        return "done"
      }
    default: {
      const unhandledKind: never = kind
      throw new Error(`Unhandled frontier kind ${String(unhandledKind)}`)
    }
  }
}

export async function processFrontierKind(
  kind: FrontierKind
): Promise<FrontierKindResult> {
  if (
    kind === "group-search" &&
    (await pendingFrontierCount("group-games")) >= GROUP_GAMES_BACKLOG_CAP
  ) {
    return { processed: 0, errors: 0 }
  }

  const batch = await nextFrontierBatch(kind, FRONTIER_BATCH_SIZE)
  if (batch.length === 0) {
    await reseedFrontier(kind, await seedTokensForKind(kind))
    return { processed: 0, errors: 0 }
  }

  const processRow = await rowProcessorFor(kind)
  const processedRowIds: number[] = []
  const retryTokensByDepth = new Map<number, string[]>()
  let errors = 0

  for (const row of batch) {
    try {
      if ((await processRow(row)) === "retry") {
        const depth = row.depth + 1
        const queued = retryTokensByDepth.get(depth)
        if (queued === undefined) retryTokensByDepth.set(depth, [row.token])
        else queued.push(row.token)
      }
    } catch (error) {
      errors += 1
      log.warn("A discovery frontier row could not be processed", {
        kind,
        token: row.token,
        error,
      })
    }
    processedRowIds.push(row.id)
  }

  await discardFrontierRows(kind, processedRowIds)
  for (const [depth, tokens] of retryTokensByDepth) {
    await enqueueFrontier(kind, tokens, depth)
  }
  return { processed: batch.length, errors }
}

export function isOmniRecommendationEnabled(): boolean {
  return config.robloSecurity !== null
}

export async function runOmniRecommendation(): Promise<void> {
  let discovered = 0
  for (const pageType of OMNI_RECOMMENDATION_PAGE_TYPES) {
    const response = await getOmniRecommendation(pageType)
    if (response === null) continue
    if (response.isSessionExpired === true) {
      log.warn(
        "The omni-recommendation session has expired; the ROBLOSECURITY cookie needs to be rotated"
      )
      break
    }
    const batch = emptyBatch()
    collectDiscovered(
      Object.values(response.contentMetadata?.Game ?? {}),
      batch
    )
    await upsertDiscoveredGames(batch.records)
    discovered += await recordDiscoveredIds(
      batch.universeIds,
      "omni-recommendation"
    )
  }
  if (discovered > 0) {
    log.info("Omni-recommendation discovery pass complete", { discovered })
  }
}
