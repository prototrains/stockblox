import {
  requestRobloxImage,
  requestRobloxJson,
  requestRobloxText,
  type RobloxImage,
} from "@server/roblox/client"
import {
  autocompleteResponseChecker,
  developerProductsResponseChecker,
  gameInfoResponseChecker,
  gamePassesResponseChecker,
  gameVotesResponseChecker,
  getSortContentResponseChecker,
  getSortsResponseChecker,
  groupGamesResponseChecker,
  groupProfileResponseChecker,
  groupSearchResponseChecker,
  multigetThumbnailResponseChecker,
  omniRecommendationResponseChecker,
  omniSearchResponseChecker,
  placeServersResponseChecker,
  promotionChannelsResponseChecker,
  socialLinksResponseChecker,
  thumbnailResponseChecker,
  universeBadgesResponseChecker,
  userProfileResponseChecker,
} from "@server/roblox/schemas"

const ACCOUNT_INFO_BASE = "https://accountinformation.roblox.com"
const APIS_BASE = "https://apis.roblox.com"
const BADGES_BASE = "https://badges.roblox.com"
const GAMES_BASE = "https://games.roblox.com"
const GROUPS_BASE = "https://groups.roblox.com"
const THUMBNAILS_BASE = "https://thumbnails.roblox.com"
const USERS_BASE = "https://users.roblox.com"
const WEB_BASE = "https://www.roblox.com"

const SERVER_SAMPLE_SIZE = 100
const GAME_PASS_PAGE_SIZE = 100
const DEVELOPER_PRODUCT_PAGE_SIZE = 50
const STORE_PAGE_MAX_ROWS = 50
const ICON_THUMBNAIL_OPTIONS = "size=512x512&format=Png&isCircular=false"
const BANNER_THUMBNAIL_OPTIONS = "countPerUniverse=1&size=768x432&format=Png"

export function newSessionId(): string {
  return crypto.randomUUID()
}

function universeIdCsv(universeIds: readonly number[]): string {
  return universeIds.join(",")
}

export function omniSearch(
  searchQuery: string,
  sessionId: string,
  pageToken: string | null
) {
  const params = new URLSearchParams({
    searchQuery,
    sessionId,
    pageType: "all",
    verticalType: "Game",
  })
  if (pageToken !== null) params.set("pageToken", pageToken)
  return requestRobloxJson({
    family: "omni-search",
    url: `${APIS_BASE}/search-api/omni-search?${params.toString()}`,
    checker: omniSearchResponseChecker(),
    auth: "optional",
  })
}

export function getSorts(
  sessionId: string,
  country: string,
  device: string,
  sortsPageToken: string | null
) {
  const params = new URLSearchParams({ sessionId, country, device })
  if (sortsPageToken !== null) params.set("sortsPageToken", sortsPageToken)
  return requestRobloxJson({
    family: "explore-sorts",
    url: `${APIS_BASE}/explore-api/v1/get-sorts?${params.toString()}`,
    checker: getSortsResponseChecker(),
    auth: "none",
  })
}

export function getSortContent(
  sessionId: string,
  sortId: string,
  country: string,
  device: string
) {
  const params = new URLSearchParams({ sessionId, sortId, country, device })
  return requestRobloxJson({
    family: "explore-sort-content",
    url: `${APIS_BASE}/explore-api/v1/get-sort-content?${params.toString()}`,
    checker: getSortContentResponseChecker(),
    auth: "none",
  })
}

export function getAutocompleteSuggestions(prefix: string) {
  return requestRobloxJson({
    family: "autocomplete",
    url: `${APIS_BASE}/games-autocomplete/v1/get-suggestion/${encodeURIComponent(prefix)}`,
    checker: autocompleteResponseChecker(),
    auth: "none",
  })
}

export function getOmniRecommendation(pageType: string) {
  return requestRobloxJson({
    family: "omni-recommendation",
    url: `${APIS_BASE}/discovery-api/omni-recommendation`,
    checker: omniRecommendationResponseChecker(),
    auth: "required",
    jsonBody: {
      sessionId: newSessionId(),
      requestId: newSessionId(),
      pageType,
      supportedTreatmentTypes: [
        "SortlessGrid",
        "Carousel",
        "HeroUnit",
        "FriendCarousel",
      ],
      sduiTreatmentTypes: ["Carousel", "HeroUnit"],
      authIntentData: { game: [] },
      maxResolution: "2048x1152",
      maxMemory: 4096,
      networkType: "wifi",
      cpuCores: 8,
    },
  })
}

export function searchGroups(keyword: string, cursor: string | null) {
  const params = new URLSearchParams({
    keyword,
    limit: "100",
    prioritizeExactMatch: "true",
    sortOrder: "Asc",
  })
  if (cursor !== null) params.set("cursor", cursor)
  return requestRobloxJson({
    family: "group-search",
    url: `${GROUPS_BASE}/v1/groups/search?${params.toString()}`,
    checker: groupSearchResponseChecker(),
    auth: "none",
  })
}

export function getGroupGames(groupId: number, cursor: string | null) {
  const params = new URLSearchParams({
    accessFilter: "Public",
    limit: "100",
    sortOrder: "Asc",
  })
  if (cursor !== null) params.set("cursor", cursor)
  return requestRobloxJson({
    family: "group-games",
    url: `${GAMES_BASE}/v2/groups/${groupId}/games?${params.toString()}`,
    checker: groupGamesResponseChecker(),
    auth: "none",
  })
}

export function getGameInfo(universeIds: readonly number[]) {
  return requestRobloxJson({
    family: "games-info",
    url: `${GAMES_BASE}/v1/games?universeIds=${universeIdCsv(universeIds)}`,
    checker: gameInfoResponseChecker(),
    auth: "none",
  })
}

export function getGameVotes(universeIds: readonly number[]) {
  return requestRobloxJson({
    family: "games-votes",
    url: `${GAMES_BASE}/v1/games/votes?universeIds=${universeIdCsv(universeIds)}`,
    checker: gameVotesResponseChecker(),
    auth: "none",
  })
}

export function getGameIcons(universeIds: readonly number[]) {
  return requestRobloxJson({
    family: "thumbnails-icons",
    url: `${THUMBNAILS_BASE}/v1/games/icons?universeIds=${universeIdCsv(universeIds)}&${ICON_THUMBNAIL_OPTIONS}`,
    checker: thumbnailResponseChecker(),
    auth: "none",
  })
}

export function getGameBanners(universeIds: readonly number[]) {
  return requestRobloxJson({
    family: "thumbnails-banners",
    url: `${THUMBNAILS_BASE}/v1/games/multiget/thumbnails?universeIds=${universeIdCsv(universeIds)}&${BANNER_THUMBNAIL_OPTIONS}`,
    checker: multigetThumbnailResponseChecker(),
    auth: "none",
  })
}

export function downloadThumbnailImage(
  imageUrl: string
): Promise<RobloxImage | null> {
  return requestRobloxImage("thumbnail-image", imageUrl)
}

export function getGroupProfile(groupId: number) {
  return requestRobloxJson({
    family: "group-profile",
    url: `${GROUPS_BASE}/v1/groups/${groupId}`,
    checker: groupProfileResponseChecker(),
    auth: "none",
  })
}

export function getGroupSocialLinks(groupId: number) {
  return requestRobloxJson({
    family: "group-social-links",
    url: `${GROUPS_BASE}/v1/groups/${groupId}/social-links`,
    checker: socialLinksResponseChecker(),
    auth: "required",
  })
}

export function getUserProfile(userId: number) {
  return requestRobloxJson({
    family: "user-profile",
    url: `${USERS_BASE}/v1/users/${userId}`,
    checker: userProfileResponseChecker(),
    auth: "none",
  })
}

export function getUserPromotionChannels(userId: number) {
  return requestRobloxJson({
    family: "user-promotion-channels",
    url: `${ACCOUNT_INFO_BASE}/v1/users/${userId}/promotion-channels`,
    checker: promotionChannelsResponseChecker(),
    auth: "none",
  })
}

export function getGameSocialLinks(universeId: number) {
  return requestRobloxJson({
    family: "game-social-links",
    url: `${GAMES_BASE}/v1/games/${universeId}/social-links/list`,
    checker: socialLinksResponseChecker(),
    auth: "required",
  })
}

export function getUniverseBadges(
  universeId: number,
  sortOrder: "Asc" | "Desc"
) {
  return requestRobloxJson({
    family: "universe-badges",
    url: `${BADGES_BASE}/v1/universes/${universeId}/badges?limit=100&sortOrder=${sortOrder}`,
    checker: universeBadgesResponseChecker(),
    auth: "none",
  })
}

export function getPlaceServers(rootPlaceId: number) {
  return requestRobloxJson({
    family: "place-servers",
    url: `${GAMES_BASE}/v1/games/${rootPlaceId}/servers/Public?sortOrder=Desc&limit=${SERVER_SAMPLE_SIZE}`,
    checker: placeServersResponseChecker(),
    auth: "none",
  })
}

export function getGamePasses(universeId: number, pageToken: string | null) {
  const params = new URLSearchParams({
    passView: "Full",
    pageSize: String(GAME_PASS_PAGE_SIZE),
  })
  if (pageToken !== null) params.set("pageToken", pageToken)
  return requestRobloxJson({
    family: "game-passes",
    url: `${APIS_BASE}/game-passes/v1/universes/${universeId}/game-passes?${params.toString()}`,
    checker: gamePassesResponseChecker(),
    auth: "none",
  })
}

export function getDeveloperProducts(
  universeId: number,
  cursor: string | null
) {
  const params = new URLSearchParams({
    limit: String(DEVELOPER_PRODUCT_PAGE_SIZE),
  })
  if (cursor !== null) params.set("cursor", cursor)
  return requestRobloxJson({
    family: "developer-products",
    url: `${APIS_BASE}/developer-products/v2/universes/${universeId}/developerproducts?${params.toString()}`,
    checker: developerProductsResponseChecker(),
    auth: "none",
  })
}

export function getStoreGamePassesHtml(rootPlaceId: number) {
  const params = new URLSearchParams({
    startIndex: "0",
    maxRows: String(STORE_PAGE_MAX_ROWS),
    placeId: String(rootPlaceId),
  })
  return requestRobloxText(
    "store-page-scrape",
    `${WEB_BASE}/games/getgamepassesinnerpartial?${params.toString()}`
  )
}
