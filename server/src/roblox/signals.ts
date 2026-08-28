import { TtlCache } from "@server/core/cache"
import { readString } from "@server/core/guards"
import {
  getDeveloperProducts,
  getGameInfo,
  getGamePasses,
  getGameSocialLinks,
  getGroupProfile,
  getPlaceServers,
  getStoreGamePassesHtml,
  getUniverseBadges,
} from "@server/roblox/endpoints"
import type {
  DeveloperProductsResponse,
  GameInfoResponse,
  GamePassesResponse,
  PlaceServersResponse,
  SocialLinksResponse,
  UniverseBadgesResponse,
} from "@server/roblox/schemas"
import type { CreatorType } from "@shared/games"
import { epochMsFromIso, MINUTE_MS } from "@shared/time"

const SNAPSHOT_TTL_MS = 10 * MINUTE_MS
const SNAPSHOT_CAPACITY = 200
const GAME_PASS_MAX_PAGES = 5
const GAME_PASS_MAX_ITEMS = 30
const DEVELOPER_PRODUCT_MAX_PAGES = 6
const DEVELOPER_PRODUCT_MAX_ITEMS = 200

const STORE_GAME_PASS_PATTERN =
  /class="[^"]*\bstore-card\b[^"]*\breal-game-pass\b[^"]*"[\s\S]{0,4000}?\/game-pass\/(\d+)\/[^"]*"[\s\S]{0,2000}?\bstore-card-name\b[^>]*title="([^"]*)"[\s\S]{0,2000}?\btext-robux\b[^>]*>(\d+)</gi

interface LiveFreshStats {
  playing: number
  visits: number
  favoritedCount: number
  createVipServersAllowed: boolean | null
  modernGenre: string | null
}

interface LiveBadgeSignals {
  badgeCount: number
  badgeAwardsPastDay: number
  newestBadgeCreatedAtMs: number | null
}

interface LiveServerSignals {
  sampledServers: number
  averageFillPct: number | null
}

interface LiveSocialLink {
  type: string
  title: string | null
  url: string
}

export interface LiveGameSignals {
  freshStats: LiveFreshStats | null
  badges: LiveBadgeSignals | null
  servers: LiveServerSignals | null
  groupMemberCount: number | null
  socialLinks: LiveSocialLink[] | null
}

interface LiveSignalsTarget {
  universeId: number
  rootPlaceId: number
  creatorId: number
  creatorType: CreatorType
}

interface StoreItem {
  id: number
  name: string
  priceRobux: number
}

interface CollectedItems {
  items: StoreItem[]
  fetchError: string | null
}

interface MonetizationCounts {
  gamePassCount: number
  developerProductCount: number
}

export interface MonetizationSnapshot {
  gamePasses: StoreItem[]
  gamePassFetchError: string | null
  developerProducts: StoreItem[]
  developerProductFetchError: string | null
}

const liveSignalsCache = new TtlCache<number, Promise<LiveGameSignals>>({
  ttlMs: SNAPSHOT_TTL_MS,
  capacity: SNAPSHOT_CAPACITY,
})

const monetizationCache = new TtlCache<number, Promise<MonetizationSnapshot>>({
  ttlMs: SNAPSHOT_TTL_MS,
  capacity: SNAPSHOT_CAPACITY,
})

function cachedByUniverse<Value>(
  cache: TtlCache<number, Promise<Value>>,
  universeId: number,
  load: () => Promise<Value>
): Promise<Value> {
  const cached = cache.get(universeId)
  if (cached !== undefined) return cached

  const pending = load()
  cache.set(universeId, pending)
  void pending.catch(() => {
    cache.delete(universeId)
  })
  return pending
}

function toFreshStats(
  response: GameInfoResponse | null
): LiveFreshStats | null {
  const entry = response?.data[0]
  if (entry === undefined) return null
  const modernGenreParts = [entry.genre_l1, entry.genre_l2]
    .map((part) => readString(part))
    .filter((part) => part !== null)
  return {
    playing: entry.playing ?? 0,
    visits: entry.visits ?? 0,
    favoritedCount: entry.favoritedCount ?? 0,
    createVipServersAllowed: entry.createVipServersAllowed ?? null,
    modernGenre:
      modernGenreParts.length > 0 ? modernGenreParts.join(" / ") : null,
  }
}

function toBadgeSignals(
  response: UniverseBadgesResponse | null
): LiveBadgeSignals | null {
  if (response === null) return null
  let badgeAwardsPastDay = 0
  let newestBadgeCreatedAtMs: number | null = null
  for (const entry of response.data) {
    const createdAtMs = epochMsFromIso(entry.created)
    if (
      createdAtMs !== null &&
      (newestBadgeCreatedAtMs === null || createdAtMs > newestBadgeCreatedAtMs)
    ) {
      newestBadgeCreatedAtMs = createdAtMs
    }
    badgeAwardsPastDay += entry.statistics?.pastDayAwardedCount ?? 0
  }
  return {
    badgeCount: response.data.length,
    badgeAwardsPastDay,
    newestBadgeCreatedAtMs,
  }
}

function toServerSignals(
  response: PlaceServersResponse | null
): LiveServerSignals | null {
  if (response === null) return null
  let playersInSample = 0
  let capacityInSample = 0
  for (const entry of response.data) {
    playersInSample += entry.playing ?? 0
    capacityInSample += entry.maxPlayers ?? 0
  }
  return {
    sampledServers: response.data.length,
    averageFillPct:
      capacityInSample > 0
        ? Math.round((playersInSample / capacityInSample) * 100)
        : null,
  }
}

function toSocialLinks(
  response: SocialLinksResponse | null
): LiveSocialLink[] | null {
  if (response === null) return null
  const links: LiveSocialLink[] = []
  for (const entry of response.data) {
    const type = readString(entry.type)
    const url = readString(entry.url)
    if (type === null || url === null) continue
    links.push({ type, title: readString(entry.title), url })
  }
  return links
}

async function loadLiveGameSignals(
  target: LiveSignalsTarget
): Promise<LiveGameSignals> {
  const samplesServers = target.rootPlaceId > 0
  const samplesGroup = target.creatorType === "Group" && target.creatorId > 0
  const [info, badges, servers, group, socialLinks] = await Promise.all([
    getGameInfo([target.universeId]),
    getUniverseBadges(target.universeId, "Desc"),
    samplesServers ? getPlaceServers(target.rootPlaceId) : null,
    samplesGroup ? getGroupProfile(target.creatorId) : null,
    getGameSocialLinks(target.universeId),
  ])

  return {
    freshStats: toFreshStats(info),
    badges: toBadgeSignals(badges),
    servers: toServerSignals(servers),
    groupMemberCount: group?.memberCount ?? null,
    socialLinks: toSocialLinks(socialLinks),
  }
}

export function fetchLiveGameSignals(
  target: LiveSignalsTarget
): Promise<LiveGameSignals> {
  return cachedByUniverse(liveSignalsCache, target.universeId, () =>
    loadLiveGameSignals(target)
  )
}

function gamePassItemsFrom(response: GamePassesResponse): StoreItem[] {
  const items: StoreItem[] = []
  for (const entry of response.gamePasses ?? []) {
    if (entry.isForSale === false) continue
    const passId = entry.id
    const name = readString(entry.displayName) ?? readString(entry.name)
    if (passId === undefined || passId <= 0 || name === null) continue
    items.push({
      id: passId,
      name,
      priceRobux: entry.price ?? entry.userBasePriceInRobux ?? 0,
    })
  }
  return items
}

function developerProductItemsFrom(
  response: DeveloperProductsResponse
): StoreItem[] {
  const items: StoreItem[] = []
  for (const entry of response.developerProducts ?? []) {
    if (entry.IsForSale === false) continue
    const productId = entry.ProductId
    const name = readString(entry.DisplayName) ?? readString(entry.Name)
    if (productId === undefined || productId <= 0 || name === null) continue
    items.push({
      id: productId,
      name,
      priceRobux: entry.PriceInRobux ?? entry.UserBasePriceInRobux ?? 0,
    })
  }
  return items
}

function storeGamePassItemsFrom(html: string): StoreItem[] {
  const items: StoreItem[] = []
  for (const match of html.matchAll(STORE_GAME_PASS_PATTERN)) {
    const [, rawId, rawName, rawPrice] = match
    const passId = Number.parseInt(rawId ?? "", 10)
    const name = readString(rawName)
    const priceRobux = Number.parseInt(rawPrice ?? "", 10)
    if (!Number.isInteger(passId) || passId <= 0 || name === null) continue
    if (!Number.isInteger(priceRobux) || priceRobux < 0) continue
    items.push({ id: passId, name, priceRobux })
  }
  return items
}

function mostExpensiveFirst(
  items: readonly StoreItem[],
  maxItems: number
): StoreItem[] {
  return items
    .toSorted((left, right) => right.priceRobux - left.priceRobux)
    .slice(0, maxItems)
}

function mergeByHighestPrice(
  merged: Map<number, StoreItem>,
  items: readonly StoreItem[]
): void {
  for (const item of items) {
    const existing = merged.get(item.id)
    if (existing === undefined || item.priceRobux > existing.priceRobux) {
      merged.set(item.id, item)
    }
  }
}

async function walkGamePasses(
  universeId: number,
  visit: (response: GamePassesResponse) => void
): Promise<boolean> {
  let pageToken: string | null = null
  for (let page = 0; page < GAME_PASS_MAX_PAGES; page += 1) {
    const response = await getGamePasses(universeId, pageToken)
    if (response === null) return false
    visit(response)
    pageToken = readString(response.nextPageToken)
    if (pageToken === null) break
  }
  return true
}

async function walkDeveloperProducts(
  universeId: number,
  visit: (response: DeveloperProductsResponse) => void
): Promise<boolean> {
  let cursor: string | null = null
  for (let page = 0; page < DEVELOPER_PRODUCT_MAX_PAGES; page += 1) {
    const response = await getDeveloperProducts(universeId, cursor)
    if (response === null) return false
    visit(response)
    cursor = readString(response.nextPageCursor)
    if (cursor === null) break
  }
  return true
}

export async function fetchMonetizationCounts(
  universeId: number
): Promise<MonetizationCounts | null> {
  let gamePassCount = 0
  const gamePassesWalked = await walkGamePasses(universeId, (response) => {
    gamePassCount += response.gamePasses?.length ?? 0
  })
  if (!gamePassesWalked) return null

  let developerProductCount = 0
  const productsWalked = await walkDeveloperProducts(universeId, (response) => {
    developerProductCount += response.developerProducts?.length ?? 0
  })
  if (!productsWalked) return null

  return { gamePassCount, developerProductCount }
}

async function collectGamePasses(
  universeId: number,
  rootPlaceId: number
): Promise<CollectedItems> {
  const merged = new Map<number, StoreItem>()
  let sourceFailed = !(await walkGamePasses(universeId, (response) => {
    mergeByHighestPrice(merged, gamePassItemsFrom(response))
  }))

  if (merged.size === 0 && rootPlaceId > 0) {
    const html = await getStoreGamePassesHtml(rootPlaceId)
    if (html === null) sourceFailed = true
    else mergeByHighestPrice(merged, storeGamePassItemsFrom(html))
  }

  const items = mostExpensiveFirst([...merged.values()], GAME_PASS_MAX_ITEMS)
  return {
    items,
    fetchError:
      items.length === 0 && sourceFailed
        ? "Roblox did not return the game pass list for this game."
        : null,
  }
}

async function collectDeveloperProducts(
  universeId: number
): Promise<CollectedItems> {
  const collected: StoreItem[] = []
  const sourceFailed = !(await walkDeveloperProducts(universeId, (response) => {
    collected.push(...developerProductItemsFrom(response))
  }))

  const items = mostExpensiveFirst(collected, DEVELOPER_PRODUCT_MAX_ITEMS)
  return {
    items,
    fetchError:
      items.length === 0 && sourceFailed
        ? "Roblox did not return the developer product list for this game."
        : null,
  }
}

async function loadMonetizationSnapshot(
  universeId: number,
  rootPlaceId: number
): Promise<MonetizationSnapshot> {
  const [gamePasses, developerProducts] = await Promise.all([
    collectGamePasses(universeId, rootPlaceId),
    collectDeveloperProducts(universeId),
  ])

  return {
    gamePasses: gamePasses.items,
    gamePassFetchError: gamePasses.fetchError,
    developerProducts: developerProducts.items,
    developerProductFetchError: developerProducts.fetchError,
  }
}

export function fetchMonetizationSnapshot(
  universeId: number,
  rootPlaceId: number
): Promise<MonetizationSnapshot> {
  return cachedByUniverse(monetizationCache, universeId, () =>
    loadMonetizationSnapshot(universeId, rootPlaceId)
  )
}
