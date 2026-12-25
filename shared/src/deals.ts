export const ACQUISITION_STATUSES = [
  "prospect",
  "contacted",
  "negotiating",
  "acquired",
] as const

export type AcquisitionStatus = (typeof ACQUISITION_STATUSES)[number]

export const OFFER_STATUSES = [
  "open",
  "countered",
  "accepted",
  "declined",
  "closed",
] as const

export type OfferStatus = (typeof OFFER_STATUSES)[number]

export const USD_PAYMENT_KINDS = [
  "usd_paypal",
  "usd_crypto",
  "usd_bank",
  "usd_other",
] as const

const OFFER_PAYMENT_KINDS = [...USD_PAYMENT_KINDS, "robux"] as const

export type OfferPaymentKind = (typeof OFFER_PAYMENT_KINDS)[number]

export type OfferVersionKind = "initial" | "counter"

export const OFFER_LIMITS = {
  titleLength: 120,
  dealInfoLength: 4000,
  paymentNoteLength: 280,
  contactLength: 280,
  messageLength: 4000,
  password: { minLength: 8, maxLength: 64 },
  percentage: { minimum: 0, maximum: 100 },
  paymentUsd: { minimum: 0, maximum: 100_000_000 },
  paymentRobux: { minimum: 0, maximum: 2_000_000_000 },
  perUser: 50,
  versionsPerOffer: 50,
  messagesPerOffer: 300,
} as const
