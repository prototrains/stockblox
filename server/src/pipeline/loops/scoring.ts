import { delay } from "@server/core/delay"
import { createLogger } from "@server/core/logger"
import type { LoopContext } from "@server/pipeline/supervisor"
import { computeScore } from "@server/scores/engine"
import {
  gameRowsFor,
  nextStaleScoreCandidates,
  nextUnscoredGames,
  persistScore,
} from "@server/scores/store"
import { MINUTE_MS, SECOND_MS } from "@shared/time"

const log = createLogger("pipeline-scoring")

const SCORE_BATCH_SIZE = 200
const SCORE_IDLE_DELAY_MS = MINUTE_MS
const SCORE_PASS_DELAY_MS = SECOND_MS
const SCORE_BACKFILL_SWEEP_INTERVAL_MS = 5 * MINUTE_MS
const SCORE_BACKFILL_IDLE_SWEEP_INTERVAL_MS = 30 * MINUTE_MS
const SCORE_SUMMARY_INTERVAL_MS = 10 * MINUTE_MS

export async function runScoreLoop(context: LoopContext): Promise<void> {
  let summaryStartedAt = Date.now()
  let scored = 0
  let backfillAfterUniverseId = 0
  let backfillResumeAt = 0

  while (!context.signal.aborted) {
    context.markProgress()
    const passStartedAt = Date.now()
    const staleIds = await nextStaleScoreCandidates(SCORE_BATCH_SIZE)

    const backfillLimit = SCORE_BATCH_SIZE - staleIds.length
    let backfillIds: number[] = []
    if (backfillLimit > 0 && passStartedAt >= backfillResumeAt) {
      backfillIds = await nextUnscoredGames(
        backfillLimit,
        backfillAfterUniverseId
      )
      if (backfillIds.length === backfillLimit) {
        backfillAfterUniverseId = backfillIds.at(-1) ?? 0
      } else {
        backfillAfterUniverseId = 0
        backfillResumeAt =
          passStartedAt +
          (backfillIds.length > 0
            ? SCORE_BACKFILL_SWEEP_INTERVAL_MS
            : SCORE_BACKFILL_IDLE_SWEEP_INTERVAL_MS)
      }
    }

    const candidates = [...staleIds, ...backfillIds]
    const rows = candidates.length === 0 ? [] : await gameRowsFor(candidates)
    if (rows.length === 0) {
      await delay(SCORE_IDLE_DELAY_MS, context.signal)
      continue
    }

    for (const game of rows) {
      if (context.signal.aborted) break
      await persistScore(game.universeId, await computeScore(game, Date.now()))
      scored += 1
      context.markProgress()
    }

    if (Date.now() - summaryStartedAt >= SCORE_SUMMARY_INTERVAL_MS) {
      log.info("Recomputed derived scores", { scored })
      summaryStartedAt = Date.now()
      scored = 0
    }
    await delay(SCORE_PASS_DELAY_MS, context.signal)
  }
}
