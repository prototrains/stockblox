import { delay } from "@server/core/delay"
import { createLogger } from "@server/core/logger"
import {
  markBadgesSampled,
  nextBadgeSampleBatch,
  pruneBadgeSamples,
  storeBadgeSamples,
} from "@server/pipeline/store/badges"
import {
  pruneCcuSamples,
  sampleCcuPage,
  sampleGlobalCcu,
} from "@server/pipeline/store/ccu"
import {
  nextGroupSampleBatch,
  pruneGroupMemberSamples,
  storeGroupMemberSample,
} from "@server/pipeline/store/groups"
import {
  pruneDailySnapshots,
  pruneDescriptionSnapshots,
  pruneImageArchives,
  pruneUpdateEvents,
  snapshotAllGamesDaily,
} from "@server/pipeline/store/snapshots"
import type { LoopContext } from "@server/pipeline/supervisor"
import { getGroupProfile, getUniverseBadges } from "@server/roblox/endpoints"
import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  utcDayStart,
  utcHourStart,
} from "@shared/time"

const log = createLogger("sampler")

const CCU_PAGE_YIELD_MS = 50
const BADGE_BATCH_SIZE = 25
const BADGE_RESAMPLE_MS = 20 * HOUR_MS
const BADGE_RETRY_MS = HOUR_MS
const BADGE_IDLE_DELAY_MS = 10 * MINUTE_MS
const BADGE_SUMMARY_INTERVAL_MS = 30 * MINUTE_MS
const GROUP_BATCH_SIZE = 10
const GROUP_IDLE_DELAY_MS = 15 * MINUTE_MS
const GROUP_SUMMARY_INTERVAL_MS = 30 * MINUTE_MS

function badgesSampledStamp(sampledAt: number, succeeded: boolean): number {
  return succeeded ? sampledAt : sampledAt - BADGE_RESAMPLE_MS + BADGE_RETRY_MS
}

export async function runCcuLoop(context: LoopContext): Promise<void> {
  while (!context.signal.aborted) {
    context.markProgress()
    const hourTs = utcHourStart(Date.now())
    const sweepStartedAt = Date.now()
    let sampled = 0
    try {
      let cursor = -1
      while (!context.signal.aborted) {
        const page = await sampleCcuPage(hourTs, cursor)
        sampled += page.sampled
        if (page.nextCursor === null) break
        cursor = page.nextCursor
        context.markProgress()
        await delay(CCU_PAGE_YIELD_MS, context.signal)
      }
      const globalCcu = await sampleGlobalCcu(hourTs)
      const pruned = await pruneCcuSamples()
      log.info("Hourly CCU sweep complete", {
        sampled,
        globalCcu,
        pruned,
        durationMs: Date.now() - sweepStartedAt,
      })
    } catch (error) {
      log.warn("Hourly CCU sweep failed to complete", { error, sampled })
    }
    await delay(hourTs + HOUR_MS - Date.now(), context.signal)
  }
}

export async function runDailySnapshotLoop(
  context: LoopContext
): Promise<void> {
  while (!context.signal.aborted) {
    context.markProgress()
    const dayTs = utcDayStart(Date.now())
    try {
      const snapshotted = await snapshotAllGamesDaily(dayTs)
      const prunedDaily = await pruneDailySnapshots()
      const prunedUpdateEvents = await pruneUpdateEvents()
      const prunedDescriptions = await pruneDescriptionSnapshots()
      const prunedImageArchives = await pruneImageArchives()
      log.info("Daily snapshot complete", {
        snapshotted,
        prunedDaily,
        prunedUpdateEvents,
        prunedDescriptions,
        prunedImageArchives,
      })
    } catch (error) {
      log.warn("Daily snapshot failed to complete", { error })
    }
    await delay(dayTs + DAY_MS - Date.now(), context.signal)
  }
}

export async function runBadgeSampleLoop(context: LoopContext): Promise<void> {
  let summaryStartedAt = Date.now()
  let universesSampled = 0
  let samplesWritten = 0
  let fetchFailures = 0
  let lastPrunedDayTs = 0

  while (!context.signal.aborted) {
    context.markProgress()
    const passStartedAt = Date.now()
    const dayTs = utcDayStart(passStartedAt)
    try {
      if (dayTs !== lastPrunedDayTs) {
        lastPrunedDayTs = dayTs
        const pruned = await pruneBadgeSamples()
        if (pruned > 0) log.info("Pruned badge stat samples", { pruned })
      }

      const batch = await nextBadgeSampleBatch(
        passStartedAt - BADGE_RESAMPLE_MS,
        BADGE_BATCH_SIZE
      )
      if (batch.length === 0) {
        await delay(BADGE_IDLE_DELAY_MS, context.signal)
        continue
      }

      for (const universeId of batch) {
        if (context.signal.aborted) break
        const response = await getUniverseBadges(universeId, "Asc")
        const sampledAt = Date.now()
        await markBadgesSampled(
          universeId,
          badgesSampledStamp(sampledAt, response !== null)
        )
        universesSampled += 1
        context.markProgress()
        if (response === null) {
          fetchFailures += 1
          continue
        }
        samplesWritten += await storeBadgeSamples(
          universeId,
          dayTs,
          sampledAt,
          response.data
        )
      }
    } catch (error) {
      log.warn("Badge sampling pass failed", { error })
      await delay(BADGE_IDLE_DELAY_MS, context.signal)
    }

    if (Date.now() - summaryStartedAt >= BADGE_SUMMARY_INTERVAL_MS) {
      log.info("Badge sampling progress", {
        universesSampled,
        samplesWritten,
        fetchFailures,
      })
      summaryStartedAt = Date.now()
      universesSampled = 0
      samplesWritten = 0
      fetchFailures = 0
    }
  }
}

export async function runGroupMemberLoop(context: LoopContext): Promise<void> {
  let summaryStartedAt = Date.now()
  let groupsSampled = 0
  let fetchFailures = 0
  let missingMemberCount = 0
  let failedGroupsDayTs = 0
  let lastPrunedDayTs = 0
  const failedGroupIds = new Set<number>()

  while (!context.signal.aborted) {
    context.markProgress()
    const dayTs = utcDayStart(Date.now())
    if (dayTs !== failedGroupsDayTs) {
      failedGroupsDayTs = dayTs
      failedGroupIds.clear()
    }
    try {
      if (dayTs !== lastPrunedDayTs) {
        lastPrunedDayTs = dayTs
        const pruned = await pruneGroupMemberSamples()
        if (pruned > 0) log.info("Pruned group member samples", { pruned })
      }

      const candidates = await nextGroupSampleBatch(
        dayTs,
        GROUP_BATCH_SIZE + failedGroupIds.size
      )
      const batch = candidates
        .filter((groupId) => !failedGroupIds.has(groupId))
        .slice(0, GROUP_BATCH_SIZE)
      if (batch.length === 0) {
        await delay(GROUP_IDLE_DELAY_MS, context.signal)
        continue
      }

      for (const groupId of batch) {
        if (context.signal.aborted) break
        const profile = await getGroupProfile(groupId)
        context.markProgress()
        if (profile === null) {
          failedGroupIds.add(groupId)
          fetchFailures += 1
          continue
        }
        if (profile.memberCount === undefined) {
          failedGroupIds.add(groupId)
          missingMemberCount += 1
          continue
        }
        await storeGroupMemberSample(groupId, dayTs, profile.memberCount)
        groupsSampled += 1
      }
    } catch (error) {
      log.warn("Group member sampling pass failed", { error })
      await delay(GROUP_IDLE_DELAY_MS, context.signal)
    }

    if (Date.now() - summaryStartedAt >= GROUP_SUMMARY_INTERVAL_MS) {
      log.info("Group member sampling progress", {
        groupsSampled,
        fetchFailures,
        missingMemberCount,
      })
      summaryStartedAt = Date.now()
      groupsSampled = 0
      fetchFailures = 0
      missingMemberCount = 0
    }
  }
}
