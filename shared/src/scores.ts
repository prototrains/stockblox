export type ValuationTier = "typical" | "established_hit" | "legacy_franchise"

export type EstimateConfidence = "high" | "medium" | "low"

export type RetentionMethod = "badgeCurve" | "newPlayerMix" | "signals"

export const BEST_BUY_TIERS = ["entry", "mid", "premium"] as const

export type BestBuyTier = (typeof BEST_BUY_TIERS)[number]

interface PriceBracket {
  minUsd: number
  maxUsd: number | null
}

export const BEST_BUY_PRICE_BRACKETS = {
  entry: { minUsd: 0, maxUsd: 25_000 },
  mid: { minUsd: 25_000, maxUsd: 250_000 },
  premium: { minUsd: 250_000, maxUsd: null },
} as const satisfies Record<BestBuyTier, PriceBracket>
