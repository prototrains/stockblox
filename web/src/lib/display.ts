import type {
  AcquisitionStatus,
  OfferPaymentKind,
  OfferStatus,
} from "@shared/deals"
import type { InvestmentRating } from "@shared/insights"
import type { Tone } from "@web/components/shared/tone"
import { formatFull } from "@web/lib/format"

export const ACQUISITION_STATUS_LABELS = {
  prospect: "Prospect",
  contacted: "Contacted",
  negotiating: "Negotiating",
  acquired: "Acquired",
} satisfies Record<AcquisitionStatus, string>

export const ACQUISITION_STATUS_TONES = {
  prospect: "prospect",
  contacted: "info",
  negotiating: "warning",
  acquired: "success",
} satisfies Record<AcquisitionStatus, Tone>

export const INVESTMENT_RATING_LABELS = {
  strong_buy: "Strong Buy",
  buy: "Buy",
  hold: "Hold",
  avoid: "Avoid",
} satisfies Record<InvestmentRating, string>

export const INVESTMENT_RATING_TONES = {
  strong_buy: "success",
  buy: "info",
  hold: "warning",
  avoid: "danger",
} satisfies Record<InvestmentRating, Tone>

export function normalizeInvestmentRating(value: string): InvestmentRating {
  const normalized = value.toLowerCase().replaceAll(/[^a-z]/g, "")
  if (normalized.includes("strong")) return "strong_buy"
  if (normalized.includes("avoid")) return "avoid"
  if (normalized.includes("hold") || normalized.includes("pass")) return "hold"
  if (normalized.includes("buy")) return "buy"
  return "hold"
}

export function confidenceTone(confidence: string): Tone {
  const normalized = confidence.trim().toLowerCase()
  if (normalized === "high") return "success"
  if (normalized === "low") return "danger"
  return "warning"
}

export const OFFER_PAYMENT_LABELS = {
  usd_paypal: "USD via PayPal",
  usd_crypto: "USD via crypto",
  usd_bank: "USD via bank transfer",
  usd_other: "USD via other",
  robux: "Robux",
} satisfies Record<OfferPaymentKind, string>

export const OFFER_PAYMENT_SHORT_LABELS = {
  usd_paypal: "PayPal",
  usd_crypto: "Crypto",
  usd_bank: "Bank",
  usd_other: "Other",
  robux: "Robux",
} satisfies Record<OfferPaymentKind, string>

export const OFFER_STATUS_LABELS = {
  open: "Open",
  countered: "Countered",
  accepted: "Accepted",
  declined: "Declined",
  closed: "Closed",
} satisfies Record<OfferStatus, string>

export const OFFER_STATUS_TONES = {
  open: "prospect",
  countered: "warning",
  accepted: "success",
  declined: "danger",
  closed: "neutral",
} satisfies Record<OfferStatus, Tone>

export function formatOfferAmount(
  kind: OfferPaymentKind,
  amount: number
): string {
  const formatted = formatFull(amount)
  return kind === "robux" ? `${formatted} Robux` : `$${formatted} USD`
}
