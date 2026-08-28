import { sql, type SQL } from "drizzle-orm"
import type { PgColumn } from "drizzle-orm/pg-core"

import { gameScores } from "@server/db/schema/game-scores"
import { games } from "@server/db/schema/games"
import type { EstimateConfidence } from "@shared/scores"
import { DAY_MS } from "@shared/time"

export const MAX_LISTED_RISK_SCORE = 7.5
export const MIN_OBSERVED_DAYS = 14
export const MIN_VOTES = 100

const FULL_EVIDENCE_DAYS = 90
const HISTORY_EVIDENCE_WEIGHT = 0.4
const DAU_EVIDENCE_WEIGHT = 0.3
const RETENTION_EVIDENCE_WEIGHT = 0.3
const HIGH_CONFIDENCE_WEIGHT = 1
const MEDIUM_CONFIDENCE_WEIGHT = 0.6
const LOW_CONFIDENCE_WEIGHT = 0.25
const STRONG_EVIDENCE = 0.7
const FAIR_EVIDENCE = 0.45

const BASE_RANK_WEIGHT = 0.75
const EVIDENCE_RANK_WEIGHT = 0.25

function confidenceWeight(column: PgColumn): SQL<number> {
  return sql<number>`case ${column}
    when 'high' then ${HIGH_CONFIDENCE_WEIGHT}::double precision
    when 'medium' then ${MEDIUM_CONFIDENCE_WEIGHT}::double precision
    when 'low' then ${LOW_CONFIDENCE_WEIGHT}::double precision
    else 0 end`
}

export function bestBuyEvidence(dayStart: number): SQL<number> {
  const observedShare = sql<number>`least(1, greatest(0,
    (${dayStart} - ${games.firstPopulatedAt})::double precision
      / ${FULL_EVIDENCE_DAYS * DAY_MS}::double precision))`
  return sql<number>`(
    ${HISTORY_EVIDENCE_WEIGHT}::double precision * ${observedShare}
    + ${DAU_EVIDENCE_WEIGHT}::double precision
      * ${confidenceWeight(gameScores.dauConfidence)}
    + ${RETENTION_EVIDENCE_WEIGHT}::double precision
      * ${confidenceWeight(gameScores.retentionConfidence)})`
}

export function bestBuyRank(evidence: SQL<number>): SQL<number> {
  return sql<number>`${gameScores.acquisitionScore}
    * (${BASE_RANK_WEIGHT}::double precision
      + ${EVIDENCE_RANK_WEIGHT}::double precision * ${evidence})`
}

export function evidenceConfidence(evidence: number): EstimateConfidence {
  if (evidence >= STRONG_EVIDENCE) return "high"
  if (evidence >= FAIR_EVIDENCE) return "medium"
  return "low"
}
