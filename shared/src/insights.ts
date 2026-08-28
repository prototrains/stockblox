export type InsightKind = "analysis" | "revenue"

export const INVESTMENT_RATINGS = [
  "strong_buy",
  "buy",
  "hold",
  "avoid",
] as const

export type InvestmentRating = (typeof INVESTMENT_RATINGS)[number]
