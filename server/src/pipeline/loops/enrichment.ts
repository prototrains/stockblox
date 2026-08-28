import { delay } from "@server/core/delay"
import { readString } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import {
  CCU_WINDOW_MS,
  nextDueAt,
  type RefreshConcern,
  retryDueAt,
  tierForCcu,
} from "@server/pipeline/refresh-policy"
import { recordStat } from "@server/pipeline/stats"
import { recentCcuByUniverse } from "@server/pipeline/store/ccu"
import {
  applyGameImages,
  applyMonetization,
  applyVotes,
  type GameUpsertRecord,
  purgeUniverses,
  type UniverseMonetization,
  type UniverseVotes,
  upsertGames,
} from "@server/pipeline/store/games"
import { archiveChangedImages } from "@server/pipeline/store/image-archive"
import {
  applyConcernSchedule,
  applyInfoSchedule,
  delayDueTimes,
  expiredMissingUniverses,
  markUniversesMissing,
  nextDueBatch,
  type RefreshCandidate,
  soonestDueAt,
} from "@server/pipeline/store/refresh"
import type { LoopContext } from "@server/pipeline/supervisor"
import {
  getGameBanners,
  getGameIcons,
  getGameInfo,
  getGameVotes,
} from "@server/roblox/endpoints"
import { fetchMonetizationCounts } from "@server/roblox/signals"
import type { CreatorType, GameImageKind } from "@shared/games"
import { epochMsFromIso, MINUTE_MS } from "@shared/time"

const log = createLogger("refresher")

const INFO_BATCH_SIZE = 50
const IMAGE_BATCH_SIZE = 100
const VOTES_BATCH_SIZE = 100
const MONETIZATION_BATCH_SIZE = 10
const MIN_IDLE_DELAY_MS = 250
const MAX_IDLE_DELAY_MS = MINUTE_MS

type ImageUrlFetcher = (
  universeIds: readonly number[]
) => Promise<Map<number, string> | null>

interface EnrichmentDefinition {
  concern: RefreshConcern
  batchSize: number
  enrich: (
    candidates: readonly RefreshCandidate[]
  ) => Promise<readonly number[]>
}

function candidateIds(candidates: readonly RefreshCandidate[]): number[] {
  return candidates.map((candidate) => candidate.universeId)
}

function normalizeCreatorType(value: string | null | undefined): CreatorType {
  return value === "Group" ? "Group" : "User"
}

async function scheduleRefreshedGames(
  records: readonly GameUpsertRecord[],
  now: number
): Promise<void> {
  const recentCcu = await recentCcuByUniverse(
    records.map((record) => record.universeId),
    CCU_WINDOW_MS
  )
  await applyInfoSchedule(
    records.map((record) => {
      const tier = tierForCcu(
        Math.max(record.playing, recentCcu.get(record.universeId) ?? 0)
      )
      return {
        universeId: record.universeId,
        tier,
        dueAt: nextDueAt("info", tier, now),
      }
    }),
    now
  )
}

async function scheduleConcern(
  concern: RefreshConcern,
  candidates: readonly RefreshCandidate[],
  now: number
): Promise<void> {
  await applyConcernSchedule(
    concern,
    candidates.map((candidate) => ({
      universeId: candidate.universeId,
      dueAt: nextDueAt(concern, candidate.tier, now),
    }))
  )
}

async function enrichInfo(
  candidates: readonly RefreshCandidate[]
): Promise<readonly number[]> {
  const universeIds = candidateIds(candidates)
  const response = await getGameInfo(universeIds)
  if (response === null) return universeIds

  const records: GameUpsertRecord[] = []
  const seenIds = new Set<number>()

  for (const entry of response.data) {
    if (entry.id <= 0) continue
    seenIds.add(entry.id)
    records.push({
      universeId: entry.id,
      rootPlaceId: entry.rootPlaceId ?? 0,
      name: entry.name ?? "",
      description: entry.description ?? null,
      playing: entry.playing ?? 0,
      visits: entry.visits ?? 0,
      favoritedCount: entry.favoritedCount ?? 0,
      maxPlayers: entry.maxPlayers ?? 0,
      price: entry.price ?? null,
      genre: readString(entry.genre_l1) ?? readString(entry.genre) ?? "All",
      primaryGenre: readString(entry.genre_l1),
      subgenre: readString(entry.genre_l2),
      vipServersAllowed: entry.createVipServersAllowed ?? null,
      creatorId: entry.creator?.id ?? 0,
      creatorName: entry.creator?.name ?? "",
      creatorType: normalizeCreatorType(entry.creator?.type),
      creatorVerified: entry.creator?.hasVerifiedBadge ?? false,
      createdAt: epochMsFromIso(entry.created),
      updatedAt: epochMsFromIso(entry.updated),
    })
  }

  if (seenIds.size === 0) return universeIds

  const now = Date.now()
  await upsertGames(records, now)
  await scheduleRefreshedGames(records, now)

  const missingIds = universeIds.filter(
    (universeId) => !seenIds.has(universeId)
  )
  if (missingIds.length > 0) {
    await markUniversesMissing(missingIds, now)
    const purgeable = await expiredMissingUniverses(missingIds, now)
    if (purgeable.length > 0) {
      const purged = await purgeUniverses(purgeable)
      log.warn("Purged universes Roblox has stopped returning", {
        purged,
        missingInBatch: missingIds.length,
      })
    }
  }

  return []
}

async function enrichVotes(
  candidates: readonly RefreshCandidate[]
): Promise<readonly number[]> {
  const universeIds = candidateIds(candidates)
  const response = await getGameVotes(universeIds)
  if (response === null) return universeIds

  const votesByUniverseId = new Map<number, UniverseVotes>()
  for (const entry of response.data) {
    votesByUniverseId.set(entry.id, {
      upVotes: entry.upVotes ?? 0,
      downVotes: entry.downVotes ?? 0,
    })
  }

  const now = Date.now()
  await applyVotes(universeIds, votesByUniverseId, now)
  await scheduleConcern("votes", candidates, now)
  return []
}

const iconUrls: ImageUrlFetcher = async (universeIds) => {
  const response = await getGameIcons(universeIds)
  if (response === null) return null
  const urlByUniverseId = new Map<number, string>()
  for (const entry of response.data) {
    const imageUrl = readString(entry.imageUrl)
    if (imageUrl !== null) urlByUniverseId.set(entry.targetId, imageUrl)
  }
  return urlByUniverseId
}

const bannerUrls: ImageUrlFetcher = async (universeIds) => {
  const response = await getGameBanners(universeIds)
  if (response === null) return null
  const urlByUniverseId = new Map<number, string>()
  for (const group of response.data) {
    const imageUrl = readString(group.thumbnails?.[0]?.imageUrl)
    if (imageUrl !== null) urlByUniverseId.set(group.universeId, imageUrl)
  }
  return urlByUniverseId
}

async function enrichImages(
  kind: GameImageKind,
  fetchUrls: ImageUrlFetcher,
  candidates: readonly RefreshCandidate[]
): Promise<readonly number[]> {
  const universeIds = candidateIds(candidates)
  const urlByUniverseId = await fetchUrls(universeIds)
  if (urlByUniverseId === null) return universeIds

  const now = Date.now()
  await applyGameImages(kind, universeIds, urlByUniverseId, now)
  await archiveChangedImages(kind, urlByUniverseId, now)
  await scheduleConcern(kind, candidates, now)
  return []
}

async function enrichMonetization(
  candidates: readonly RefreshCandidate[]
): Promise<readonly number[]> {
  const counts: UniverseMonetization[] = []
  const fetched: RefreshCandidate[] = []
  const failedIds: number[] = []

  for (const candidate of candidates) {
    const monetization = await fetchMonetizationCounts(candidate.universeId)
    if (monetization === null) {
      failedIds.push(candidate.universeId)
      continue
    }
    counts.push({ universeId: candidate.universeId, ...monetization })
    fetched.push(candidate)
  }

  const now = Date.now()
  await applyMonetization(counts, now)
  await scheduleConcern("monetization", fetched, now)
  return failedIds
}

async function idleDelayMs(
  concern: RefreshConcern,
  now: number
): Promise<number> {
  const soonest = await soonestDueAt(concern)
  if (soonest === null) return MAX_IDLE_DELAY_MS
  return Math.min(MAX_IDLE_DELAY_MS, Math.max(MIN_IDLE_DELAY_MS, soonest - now))
}

export async function runEnrichmentLoop(
  definition: EnrichmentDefinition,
  context: LoopContext
): Promise<void> {
  while (!context.signal.aborted) {
    context.markProgress()
    const now = Date.now()
    const candidates = await nextDueBatch(
      definition.concern,
      definition.batchSize,
      now
    )
    if (candidates.length === 0) {
      await delay(await idleDelayMs(definition.concern, now), context.signal)
      continue
    }

    const failedIds = await definition.enrich(candidates)
    if (failedIds.length > 0) {
      await delayDueTimes(
        definition.concern,
        failedIds,
        retryDueAt(definition.concern, Date.now())
      )
      log.warn("Enrichment fetches failed and were rescheduled for retry", {
        concern: definition.concern,
        universes: failedIds.length,
      })
    }
    const enriched = candidates.length - failedIds.length
    if (enriched > 0) recordStat.enriched(definition.concern, enriched)
  }
}

export const ENRICHMENT_LOOPS: readonly EnrichmentDefinition[] = [
  { concern: "info", batchSize: INFO_BATCH_SIZE, enrich: enrichInfo },
  { concern: "votes", batchSize: VOTES_BATCH_SIZE, enrich: enrichVotes },
  {
    concern: "icon",
    batchSize: IMAGE_BATCH_SIZE,
    enrich: (candidates) => enrichImages("icon", iconUrls, candidates),
  },
  {
    concern: "banner",
    batchSize: IMAGE_BATCH_SIZE,
    enrich: (candidates) => enrichImages("banner", bannerUrls, candidates),
  },
  {
    concern: "monetization",
    batchSize: MONETIZATION_BATCH_SIZE,
    enrich: enrichMonetization,
  },
]
