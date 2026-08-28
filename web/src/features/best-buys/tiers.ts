import {
  stripSearchParams,
  type SearchSchemaInput,
} from "@tanstack/react-router"

import {
  BEST_BUY_PRICE_BRACKETS,
  BEST_BUY_TIERS,
  type BestBuyTier,
} from "@shared/scores"
import type { Tone } from "@web/components/shared/tone"
import { formatUsd } from "@web/lib/format"
import { Icons, type IconComponent } from "@web/lib/icons"

export const BUY_TIER_CONFIG = {
  entry: { icon: Icons.TrendingUp, tone: "success" },
  mid: { icon: Icons.Star, tone: "info" },
  premium: { icon: Icons.Trophy, tone: "warning" },
} satisfies Record<BestBuyTier, { icon: IconComponent; tone: Tone }>

export const DEFAULT_BUY_TIER: BestBuyTier = "mid"

interface BestBuysSearch {
  tier: BestBuyTier
}

function isBestBuyTier(value: unknown): value is BestBuyTier {
  return BEST_BUY_TIERS.some((tier) => tier === value)
}

export function validateBestBuysSearch(
  raw: Partial<BestBuysSearch> & SearchSchemaInput
): BestBuysSearch {
  return { tier: isBestBuyTier(raw.tier) ? raw.tier : DEFAULT_BUY_TIER }
}

export const stripBestBuysSearchDefaults = stripSearchParams<BestBuysSearch>({
  tier: DEFAULT_BUY_TIER,
})

export function buyTierLabel(tier: BestBuyTier): string {
  const bracket = BEST_BUY_PRICE_BRACKETS[tier]
  if (bracket.maxUsd === null) return `${formatUsd(bracket.minUsd)}+`
  if (bracket.minUsd === 0) return `Under ${formatUsd(bracket.maxUsd)}`
  return `${formatUsd(bracket.minUsd)} - ${formatUsd(bracket.maxUsd)}`
}
