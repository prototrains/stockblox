import {
  OFFER_LIMITS,
  USD_PAYMENT_KINDS,
  type OfferPaymentKind,
} from "@shared/deals"
import type { OfferCounterInput } from "@web/features/offers/queries"

export { USD_PAYMENT_KINDS }

export const MAX_OFFER_TITLE_LENGTH = OFFER_LIMITS.titleLength
export const MAX_OFFER_DEAL_INFO_LENGTH = OFFER_LIMITS.dealInfoLength
export const MAX_OFFER_PAYMENT_NOTE_LENGTH = OFFER_LIMITS.paymentNoteLength
export const MAX_OFFER_CONTACT_LENGTH = OFFER_LIMITS.contactLength
export const MAX_OFFER_MESSAGE_LENGTH = OFFER_LIMITS.messageLength
export const MIN_OFFER_PASSWORD_LENGTH = OFFER_LIMITS.password.minLength
export const MAX_OFFER_PASSWORD_LENGTH = OFFER_LIMITS.password.maxLength

type UsdPaymentKind = (typeof USD_PAYMENT_KINDS)[number]

export function isUsdPaymentKind(value: unknown): value is UsdPaymentKind {
  return USD_PAYMENT_KINDS.some((kind) => kind === value)
}

export interface OfferVersionForm {
  title: string
  percentage: string
  paymentKind: OfferPaymentKind
  paymentAmount: string
  paymentNote: string
  provideLiveOps: boolean
  dealInfo: string
}

export type OfferVersionErrors = Partial<Record<keyof OfferVersionForm, string>>

type OfferVersionValidation =
  | { ok: true; value: OfferCounterInput }
  | { ok: false; errors: OfferVersionErrors }

export function emptyOfferVersionForm(): OfferVersionForm {
  return {
    title: "",
    percentage: "10",
    paymentKind: "usd_paypal",
    paymentAmount: "",
    paymentNote: "",
    provideLiveOps: false,
    dealInfo: "",
  }
}

function parseWholeNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const parsed = Number.parseInt(trimmed, 10)
  return Number.isSafeInteger(parsed) ? parsed : null
}

export function validateOfferVersion(
  form: OfferVersionForm
): OfferVersionValidation {
  const errors: OfferVersionErrors = {}

  const title = form.title.trim()
  if (title.length === 0) errors.title = "Required."

  const dealInfo = form.dealInfo.trim()
  if (dealInfo.length === 0) errors.dealInfo = "Required."

  const percentage = parseWholeNumber(form.percentage)
  if (percentage === null || percentage > OFFER_LIMITS.percentage.maximum) {
    errors.percentage = `Enter a whole number between ${OFFER_LIMITS.percentage.minimum} and ${OFFER_LIMITS.percentage.maximum}.`
  }

  const maxAmount =
    form.paymentKind === "robux"
      ? OFFER_LIMITS.paymentRobux.maximum
      : OFFER_LIMITS.paymentUsd.maximum
  const paymentAmount = parseWholeNumber(form.paymentAmount)
  if (paymentAmount === null || paymentAmount > maxAmount) {
    errors.paymentAmount = `Enter a whole number up to ${maxAmount.toLocaleString("en-US")}.`
  }

  if (
    percentage === null ||
    paymentAmount === null ||
    Object.keys(errors).length > 0
  ) {
    return { ok: false, errors }
  }

  const paymentNote = form.paymentNote.trim()
  const shared = {
    title,
    percentage,
    provideLiveOps: form.provideLiveOps,
    dealInfo,
    ...(paymentNote.length > 0 ? { paymentNote } : {}),
  }

  if (form.paymentKind === "robux") {
    return {
      ok: true,
      value: { ...shared, paymentKind: "robux", paymentAmount },
    }
  }
  return {
    ok: true,
    value: { ...shared, paymentKind: form.paymentKind, paymentAmount },
  }
}

const PASSWORD_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
const GENERATED_PASSWORD_LENGTH = 8
const UNBIASED_BYTE_LIMIT = 256 - (256 % PASSWORD_ALPHABET.length)

export function generateOfferPassword(): string {
  let password = ""
  while (password.length < GENERATED_PASSWORD_LENGTH) {
    const bytes = crypto.getRandomValues(
      new Uint8Array(GENERATED_PASSWORD_LENGTH)
    )
    for (const byte of bytes) {
      if (byte >= UNBIASED_BYTE_LIMIT) continue
      password += PASSWORD_ALPHABET.charAt(byte % PASSWORD_ALPHABET.length)
      if (password.length === GENERATED_PASSWORD_LENGTH) break
    }
  }
  return password
}
