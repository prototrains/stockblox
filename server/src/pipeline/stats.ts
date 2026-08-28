import { count } from "drizzle-orm"

import { db } from "@server/db"
import { badgeStatSamples } from "@server/db/schema/badges"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { discoveredIds } from "@server/db/schema/discovered-ids"
import {
  FRONTIER_KINDS,
  scrapeFrontier,
  type FrontierKind,
} from "@server/db/schema/scrape-frontier"
import type { RefreshConcern } from "@server/pipeline/refresh-policy"

export type DiscoverySource = FrontierKind | "omni-recommendation"

export const DISCOVERY_SOURCES = [
  ...FRONTIER_KINDS,
  "omni-recommendation",
] as const satisfies readonly DiscoverySource[]

export interface PipelineStats {
  discovered: number
  discoveredBySource: Record<DiscoverySource, number>
  keywordsHarvested: number
  ccuSamples: number
  badgeSamples: number
  frontierDepth: Record<FrontierKind, number>
  enriched: Record<RefreshConcern, number>
}

const stats: PipelineStats = {
  discovered: 0,
  discoveredBySource: {
    "keyword-search": 0,
    chart: 0,
    autocomplete: 0,
    "group-search": 0,
    "group-games": 0,
    "omni-recommendation": 0,
  },
  keywordsHarvested: 0,
  ccuSamples: 0,
  badgeSamples: 0,
  frontierDepth: {
    "keyword-search": 0,
    chart: 0,
    autocomplete: 0,
    "group-search": 0,
    "group-games": 0,
  },
  enriched: { info: 0, votes: 0, icon: 0, banner: 0, monetization: 0 },
}

export const recordStat = {
  discovered(added: number, source: DiscoverySource): void {
    stats.discovered += added
    stats.discoveredBySource[source] += added
  },
  discoveredPurged(purged: number): void {
    stats.discovered -= purged
  },
  keywordsHarvested(harvested: number): void {
    stats.keywordsHarvested += harvested
  },
  enriched(concern: RefreshConcern, enriched: number): void {
    stats.enriched[concern] += enriched
  },
  ccuSamplesAdded(added: number): void {
    stats.ccuSamples += added
  },
  ccuSamplesRemoved(removed: number): void {
    stats.ccuSamples -= removed
  },
  badgeSamplesAdded(added: number): void {
    stats.badgeSamples += added
  },
  badgeSamplesRemoved(removed: number): void {
    stats.badgeSamples -= removed
  },
  frontierEnqueued(kind: FrontierKind, added: number): void {
    stats.frontierDepth[kind] += added
  },
  frontierDiscarded(kind: FrontierKind, removed: number): void {
    stats.frontierDepth[kind] -= removed
  },
  frontierReseeded(kind: FrontierKind, depth: number): void {
    stats.frontierDepth[kind] = depth
  },
}

export async function seedPipelineStats(): Promise<void> {
  const [discovered, ccuSampleCount, badgeSampleCount, depthRows] =
    await Promise.all([
      db.$count(discoveredIds),
      db.$count(ccuSamples),
      db.$count(badgeStatSamples),
      db
        .select({ kind: scrapeFrontier.kind, depth: count() })
        .from(scrapeFrontier)
        .groupBy(scrapeFrontier.kind),
    ])

  stats.discovered = discovered
  stats.ccuSamples = ccuSampleCount
  stats.badgeSamples = badgeSampleCount
  for (const kind of FRONTIER_KINDS) stats.frontierDepth[kind] = 0
  for (const row of depthRows) stats.frontierDepth[row.kind] = row.depth
}

export function pipelineStatsSnapshot(): PipelineStats {
  return {
    ...stats,
    discoveredBySource: { ...stats.discoveredBySource },
    frontierDepth: { ...stats.frontierDepth },
    enriched: { ...stats.enriched },
  }
}
