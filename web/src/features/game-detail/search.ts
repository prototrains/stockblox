import {
  stripSearchParams,
  type SearchSchemaInput,
} from "@tanstack/react-router"

import { CCU_RANGES, DEFAULT_CCU_RANGE } from "@shared/games"
import { epochMsFromDayKey } from "@shared/time"
import type { CcuRange } from "@web/features/game-detail/queries"

interface GameDetailSearch {
  range: CcuRange
  at?: string
}

function isCcuRange(value: unknown): value is CcuRange {
  return CCU_RANGES.some((range) => range === value)
}

function readDayKey(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  return epochMsFromDayKey(value) === null ? undefined : value
}

export function validateGameDetailSearch(
  raw: Partial<GameDetailSearch> & SearchSchemaInput
): GameDetailSearch {
  const range = isCcuRange(raw.range) ? raw.range : DEFAULT_CCU_RANGE
  const at = readDayKey(raw.at)
  return at === undefined ? { range } : { range, at }
}

export const stripGameDetailSearchDefaults =
  stripSearchParams<GameDetailSearch>({ range: DEFAULT_CCU_RANGE })
