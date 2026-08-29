import { delay } from "@server/core/delay"
import { createLogger } from "@server/core/logger"
import {
  FRONTIER_KINDS,
  type FrontierKind,
} from "@server/db/schema/scrape-frontier"
import {
  isOmniRecommendationEnabled,
  processFrontierKind,
  runOmniRecommendation,
} from "@server/pipeline/loops/discovery"
import {
  ENRICHMENT_LOOPS,
  runEnrichmentLoop,
} from "@server/pipeline/loops/enrichment"
import {
  runBadgeSampleLoop,
  runCcuLoop,
  runDailySnapshotLoop,
  runGroupMemberLoop,
} from "@server/pipeline/loops/sampling"
import { runScoreLoop } from "@server/pipeline/loops/scoring"
import {
  DISCOVERY_SOURCES,
  type PipelineStats,
  pipelineStatsSnapshot,
} from "@server/pipeline/stats"
import { pruneKeywords } from "@server/pipeline/store/keywords"
import {
  type EnrichmentAggregates,
  enrichmentAggregates,
  persistStatTotals,
  refreshTierCounts,
} from "@server/pipeline/store/status"
import type { LoopContext, LoopDefinition } from "@server/pipeline/supervisor"
import { describeThrottledFamilies } from "@server/roblox/limits"
import { HOUR_MS, SECOND_MS } from "@shared/time"

const log = createLogger("scheduler")

const EMPTY_FRONTIER_DELAY_MS = SECOND_MS
const FRONTIER_YIELD_MS = 25
const DISCOVERY_GAME_CEILING = 25_000
const CEILING_RECHECK_INTERVAL_MS = 60 * SECOND_MS
const OMNI_RECOMMENDATION_INTERVAL_MS = 70 * SECOND_MS
const STATUS_INTERVAL_MS = 30 * SECOND_MS
const AGGREGATE_REFRESH_EVERY_TICKS = 2
const KEYWORD_MAINTENANCE_INTERVAL_MS = HOUR_MS

function logDiscoveryActivity(
  stats: PipelineStats,
  previous: PipelineStats
): void {
  const bySource: Record<string, number> = {}
  let found = 0
  for (const source of DISCOVERY_SOURCES) {
    const sourceFound =
      stats.discoveredBySource[source] - previous.discoveredBySource[source]
    if (sourceFound > 0) {
      bySource[source] = sourceFound
      found += sourceFound
    }
  }
  if (found > 0) {
    log.info(`Discovered ${found} new universes in the last 30s`, bySource)
  }
  log.info("Discovery queues", stats.frontierDepth)
}

async function logEnrichmentActivity(
  stats: PipelineStats,
  previous: PipelineStats,
  aggregates: EnrichmentAggregates
): Promise<void> {
  log.info("Pipeline totals", {
    discovered: stats.discovered,
    games: aggregates.games,
    indexed: aggregates.indexed,
    ccuSamples: stats.ccuSamples,
    badgeSamples: stats.badgeSamples,
  })
  const enriched: Record<string, number> = {}
  for (const definition of ENRICHMENT_LOOPS) {
    const concernCount =
      stats.enriched[definition.concern] - previous.enriched[definition.concern]
    if (concernCount > 0) enriched[definition.concern] = concernCount
  }
  if (Object.keys(enriched).length > 0) {
    log.info("Enriched universes in the last 60s", enriched)
  }
  log.info("Enrichment coverage", {
    info: aggregates.info,
    votes: aggregates.votes,
    icon: aggregates.icon,
    banner: aggregates.banner,
  })
  log.info("Refresh tiers", await refreshTierCounts())
  const harvested = stats.keywordsHarvested - previous.keywordsHarvested
  if (harvested > 0) {
    log.info(
      `Harvested ${harvested} new search keywords from autocomplete in the last 60s`
    )
  }
}

async function runStatusLoop(context: LoopContext): Promise<void> {
  let aggregates = await enrichmentAggregates()
  await persistStatTotals(aggregates, pipelineStatsSnapshot().ccuSamples)
  let previousTickStats = pipelineStatsSnapshot()
  let previousMinuteStats = previousTickStats
  let previousCaps = ""
  let tick = 0

  while (!context.signal.aborted) {
    await delay(STATUS_INTERVAL_MS, context.signal)
    if (context.signal.aborted) break
    context.markProgress()
    tick += 1

    const stats = pipelineStatsSnapshot()
    logDiscoveryActivity(stats, previousTickStats)
    previousTickStats = stats

    const caps = describeThrottledFamilies()
    if (caps !== previousCaps) {
      if (caps.length > 0) {
        log.info(`Self-imposed slowdowns after Roblox 429s: ${caps}`)
      } else {
        log.info(
          "All self-imposed Roblox slowdowns have recovered to their full budgets"
        )
      }
      previousCaps = caps
    }

    if (tick % AGGREGATE_REFRESH_EVERY_TICKS === 0) {
      aggregates = await enrichmentAggregates()
      await persistStatTotals(aggregates, stats.ccuSamples)
      await logEnrichmentActivity(stats, previousMinuteStats, aggregates)
      previousMinuteStats = stats
    }
  }
}

async function runKeywordMaintenanceLoop(context: LoopContext): Promise<void> {
  while (!context.signal.aborted) {
    await delay(KEYWORD_MAINTENANCE_INTERVAL_MS, context.signal)
    if (context.signal.aborted) break
    context.markProgress()

    const pruned = await pruneKeywords()
    if (pruned > 0) {
      log.info(`Pruned ${pruned} low-yield keywords over the retention cap`)
    }
  }
}

let ceilingCheckedAt = 0
let discoveryAtCeiling = false

async function discoveryCeilingReached(): Promise<boolean> {
  const now = Date.now()
  if (now - ceilingCheckedAt >= CEILING_RECHECK_INTERVAL_MS) {
    const aggregates = await enrichmentAggregates()
    const reached = aggregates.games >= DISCOVERY_GAME_CEILING
    if (reached !== discoveryAtCeiling) {
      log.info(
        reached
          ? `Discovery paused at the ${DISCOVERY_GAME_CEILING} game ceiling; sampling and scoring continue`
          : "Discovery resumed below the game ceiling"
      )
    }
    discoveryAtCeiling = reached
    ceilingCheckedAt = now
  }
  return discoveryAtCeiling
}

async function runFrontierLoop(
  kind: FrontierKind,
  context: LoopContext
): Promise<void> {
  while (!context.signal.aborted) {
    context.markProgress()
    if (await discoveryCeilingReached()) {
      await delay(CEILING_RECHECK_INTERVAL_MS, context.signal)
      continue
    }
    const result = await processFrontierKind(kind)
    if (result.processed === 0) {
      await delay(EMPTY_FRONTIER_DELAY_MS, context.signal)
      continue
    }
    if (result.errors > 0) {
      log.warn("A discovery frontier batch reported row errors", {
        kind,
        errors: result.errors,
        processed: result.processed,
      })
    }
    await delay(FRONTIER_YIELD_MS, context.signal)
  }
}

async function runOmniRecommendationLoop(context: LoopContext): Promise<void> {
  while (!context.signal.aborted) {
    context.markProgress()
    await runOmniRecommendation()
    await delay(OMNI_RECOMMENDATION_INTERVAL_MS, context.signal)
  }
}

export function pipelineLoops(): LoopDefinition[] {
  const loops: LoopDefinition[] = [
    { name: "status", run: runStatusLoop },
    { name: "keyword-maintenance", run: runKeywordMaintenanceLoop },
    { name: "ccu", run: runCcuLoop },
    { name: "daily-snapshot", run: runDailySnapshotLoop },
    { name: "badge-sample", run: runBadgeSampleLoop },
    { name: "group-member", run: runGroupMemberLoop },
    { name: "scores", run: runScoreLoop },
  ]
  for (const definition of ENRICHMENT_LOOPS) {
    loops.push({
      name: definition.concern,
      run: (context) => runEnrichmentLoop(definition, context),
    })
  }
  for (const kind of FRONTIER_KINDS) {
    loops.push({
      name: `frontier-${kind}`,
      run: (context) => runFrontierLoop(kind, context),
    })
  }
  if (isOmniRecommendationEnabled()) {
    loops.push({
      name: "omni-recommendation",
      run: runOmniRecommendationLoop,
    })
  } else {
    log.info(
      "Omni-recommendation discovery is off: no ROBLOSECURITY cookie is configured"
    )
  }
  return loops
}
