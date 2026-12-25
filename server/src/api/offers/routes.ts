import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import { enforceRateLimit } from "@server/api/lifecycle"
import { PUBLIC_ID_PATTERN } from "@server/api/offers/public-id"
import {
  createOffer,
  getOfferDetail,
  listOffersForUser,
  lookupOffer,
  postCounter,
  postMessage,
  setOfferStatus,
  unlockOffer,
} from "@server/api/offers/service"
import {
  literalUnion,
  trimmedString,
  universeIdSchema,
} from "@server/api/validation"
import { OFFER_LIMITS, OFFER_STATUSES, USD_PAYMENT_KINDS } from "@shared/deals"

const versionFields = {
  title: trimmedString({ minLength: 1, maxLength: OFFER_LIMITS.titleLength }),
  percentage: t.Integer(OFFER_LIMITS.percentage),
  paymentNote: t.Optional(
    trimmedString({ maxLength: OFFER_LIMITS.paymentNoteLength })
  ),
  provideLiveOps: t.Boolean(),
  dealInfo: trimmedString({
    minLength: 1,
    maxLength: OFFER_LIMITS.dealInfoLength,
  }),
}

const usdPaymentFields = {
  paymentKind: literalUnion(USD_PAYMENT_KINDS),
  paymentAmount: t.Integer(OFFER_LIMITS.paymentUsd),
}

const robuxPaymentFields = {
  paymentKind: t.Literal("robux"),
  paymentAmount: t.Integer(OFFER_LIMITS.paymentRobux),
}

const creationFields = {
  universeId: universeIdSchema,
  password: t.String(OFFER_LIMITS.password),
  initiatorContact: t.Optional(
    trimmedString({ maxLength: OFFER_LIMITS.contactLength })
  ),
}

const offerCreateBody = t.Union([
  t.Object({ ...creationFields, ...versionFields, ...usdPaymentFields }),
  t.Object({ ...creationFields, ...versionFields, ...robuxPaymentFields }),
])

const offerCounterBody = t.Union([
  t.Object({ ...versionFields, ...usdPaymentFields }),
  t.Object({ ...versionFields, ...robuxPaymentFields }),
])

const offerPublicIdParam = t.Object({
  publicId: t.String({ pattern: PUBLIC_ID_PATTERN }),
})

const offerUnlockBody = t.Object({
  password: t.String({
    minLength: 1,
    maxLength: OFFER_LIMITS.password.maxLength,
  }),
})

const offerMessageBody = t.Object({
  body: trimmedString({ minLength: 1, maxLength: OFFER_LIMITS.messageLength }),
})

const offerStatusBody = t.Object({
  status: literalUnion(OFFER_STATUSES),
})

export const myOffersRoutes = new Elysia({
  name: "my-offers",
  prefix: "/api/me/offers",
})
  .use(authMacro)
  .get(
    "/",
    async ({ userId }) => ({ items: await listOffersForUser(userId) }),
    { auth: true }
  )

export const offerRoomRoutes = new Elysia({
  name: "offer-room",
  prefix: "/api/offers",
})
  .use(authMacro)
  .post("/", ({ body, userId }) => createOffer(userId, body), {
    auth: true,
    body: offerCreateBody,
  })
  .get(
    "/:publicId",
    ({ params, userId }) => lookupOffer(userId, params.publicId),
    { auth: true, params: offerPublicIdParam }
  )
  .get(
    "/:publicId/full",
    ({ params, userId }) => getOfferDetail(userId, params.publicId),
    { auth: true, params: offerPublicIdParam }
  )
  .post(
    "/:publicId/unlock",
    ({ body, params, set, userId }) => {
      enforceRateLimit(
        "offerUnlock",
        `${params.publicId}:${userId}`,
        set.headers
      )
      enforceRateLimit("offerUnlockPerOffer", params.publicId, set.headers)
      return unlockOffer(userId, params.publicId, body.password)
    },
    { auth: true, params: offerPublicIdParam, body: offerUnlockBody }
  )
  .post(
    "/:publicId/counter",
    ({ body, params, userId }) => postCounter(userId, params.publicId, body),
    { auth: true, params: offerPublicIdParam, body: offerCounterBody }
  )
  .post(
    "/:publicId/messages",
    ({ body, params, userId }) =>
      postMessage(userId, params.publicId, body.body),
    { auth: true, params: offerPublicIdParam, body: offerMessageBody }
  )
  .put(
    "/:publicId/status",
    ({ body, params, userId }) =>
      setOfferStatus(userId, params.publicId, body.status),
    { auth: true, params: offerPublicIdParam, body: offerStatusBody }
  )
