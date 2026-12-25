import { and, asc, count, desc, eq, inArray } from "drizzle-orm"

import { resolveUsername } from "@server/api/auth"
import {
  assertGameExists,
  getGamesByIds,
  type GameCard,
} from "@server/api/games/service"
import {
  hashOfferPassword,
  verifyOfferPassword,
} from "@server/api/offers/password"
import { generateOfferPublicId } from "@server/api/offers/public-id"
import {
  AppError,
  forbidden,
  internalError,
  notFound,
} from "@server/core/errors"
import { bindChunks } from "@server/core/pg"
import { db } from "@server/db"
import {
  offerAccess,
  offerMessages,
  offerVersions,
  offers,
} from "@server/db/schema/offers"
import { OFFER_LIMITS, type OfferStatus } from "@shared/deals"

const PUBLIC_ID_ATTEMPTS = 4

type OfferRow = typeof offers.$inferSelect

type OfferVersionInput = Pick<
  typeof offerVersions.$inferInsert,
  | "title"
  | "percentage"
  | "paymentKind"
  | "paymentAmount"
  | "paymentNote"
  | "provideLiveOps"
  | "dealInfo"
>

interface CreateOfferInput extends OfferVersionInput {
  universeId: number
  password: string
  initiatorContact?: string
}

type OfferVersionView = Omit<typeof offerVersions.$inferSelect, "offerId">

export type OfferMessageView = Omit<
  typeof offerMessages.$inferSelect,
  "offerId"
>

export interface OfferSummary extends Pick<
  OfferRow,
  | "publicId"
  | "universeId"
  | "initiatorUserId"
  | "initiatorUsername"
  | "status"
  | "createdAt"
  | "lastActivityAt"
> {
  latestVersion: OfferVersionView | null
  versionCount: number
  messageCount: number
  isInitiator: boolean
  unread: boolean
  game: GameCard | null
}

export interface OfferDetail extends Pick<
  OfferRow,
  | "publicId"
  | "universeId"
  | "initiatorUserId"
  | "initiatorUsername"
  | "initiatorContact"
  | "status"
  | "createdAt"
  | "lastActivityAt"
> {
  latestVersion: OfferVersionView | null
  isInitiator: boolean
  game: GameCard | null
  versions: OfferVersionView[]
  messages: OfferMessageView[]
}

export interface OfferLookup extends Pick<
  OfferRow,
  | "publicId"
  | "universeId"
  | "initiatorUserId"
  | "initiatorUsername"
  | "status"
  | "createdAt"
> {
  unlocked: boolean
  isInitiator: boolean
  game: GameCard | null
}

const versionViewColumns = {
  id: offerVersions.id,
  kind: offerVersions.kind,
  title: offerVersions.title,
  percentage: offerVersions.percentage,
  paymentKind: offerVersions.paymentKind,
  paymentAmount: offerVersions.paymentAmount,
  paymentNote: offerVersions.paymentNote,
  provideLiveOps: offerVersions.provideLiveOps,
  dealInfo: offerVersions.dealInfo,
  authorUserId: offerVersions.authorUserId,
  authorUsername: offerVersions.authorUsername,
  createdAt: offerVersions.createdAt,
}

const messageViewColumns = {
  id: offerMessages.id,
  authorUserId: offerMessages.authorUserId,
  authorUsername: offerMessages.authorUsername,
  body: offerMessages.body,
  createdAt: offerMessages.createdAt,
}

async function loadOffer(publicId: string): Promise<OfferRow> {
  const rows = await db
    .select()
    .from(offers)
    .where(eq(offers.publicId, publicId))
  const offer = rows[0]
  if (offer === undefined) throw notFound("That offer does not exist.")
  return offer
}

async function hasAccessRow(offerId: number, userId: string): Promise<boolean> {
  const rows = await db
    .select({ userId: offerAccess.userId })
    .from(offerAccess)
    .where(
      and(eq(offerAccess.offerId, offerId), eq(offerAccess.userId, userId))
    )
  return rows[0] !== undefined
}

async function touchAccess(
  offerId: number,
  userId: string,
  at: number
): Promise<boolean> {
  const rows = await db
    .update(offerAccess)
    .set({ lastSeenAt: at })
    .where(
      and(eq(offerAccess.offerId, offerId), eq(offerAccess.userId, userId))
    )
    .returning({ userId: offerAccess.userId })
  return rows[0] !== undefined
}

async function grantAccess(
  offerId: number,
  userId: string,
  at: number
): Promise<void> {
  await db
    .insert(offerAccess)
    .values({ offerId, userId, unlockedAt: at, lastSeenAt: at })
    .onConflictDoUpdate({
      target: [offerAccess.offerId, offerAccess.userId],
      set: { lastSeenAt: at, unlockedAt: at },
    })
}

async function requireAccess(
  offer: OfferRow,
  userId: string,
  at: number
): Promise<void> {
  if (await touchAccess(offer.id, userId, at)) return
  if (offer.initiatorUserId !== userId) {
    throw new AppError(
      "OFFER_LOCKED",
      "Enter the offer password to view this deal room."
    )
  }
  await grantAccess(offer.id, userId, at)
}

async function bumpActivity(
  offer: OfferRow,
  status: OfferStatus,
  at: number
): Promise<OfferRow> {
  await db
    .update(offers)
    .set({ status, updatedAt: at, lastActivityAt: at })
    .where(eq(offers.id, offer.id))
  return { ...offer, status, updatedAt: at, lastActivityAt: at }
}

async function buildDetail(
  offer: OfferRow,
  userId: string
): Promise<OfferDetail> {
  const [versions, messages, games] = await Promise.all([
    db
      .select(versionViewColumns)
      .from(offerVersions)
      .where(eq(offerVersions.offerId, offer.id))
      .orderBy(desc(offerVersions.id)),
    db
      .select(messageViewColumns)
      .from(offerMessages)
      .where(eq(offerMessages.offerId, offer.id))
      .orderBy(asc(offerMessages.id)),
    getGamesByIds([offer.universeId]),
  ])
  return {
    publicId: offer.publicId,
    universeId: offer.universeId,
    initiatorUserId: offer.initiatorUserId,
    initiatorUsername: offer.initiatorUsername,
    initiatorContact: offer.initiatorContact,
    status: offer.status,
    createdAt: offer.createdAt,
    lastActivityAt: offer.lastActivityAt,
    latestVersion: versions[0] ?? null,
    isInitiator: offer.initiatorUserId === userId,
    game: games[0] ?? null,
    versions,
    messages,
  }
}

async function countOffersForUser(userId: string): Promise<number> {
  const rows = await db
    .select({ total: count() })
    .from(offers)
    .where(eq(offers.initiatorUserId, userId))
  return rows[0]?.total ?? 0
}

async function insertOffer(
  values: Omit<typeof offers.$inferInsert, "publicId">
): Promise<OfferRow> {
  for (let attempt = 0; attempt < PUBLIC_ID_ATTEMPTS; attempt += 1) {
    const rows = await db
      .insert(offers)
      .values({ ...values, publicId: generateOfferPublicId() })
      .onConflictDoNothing({ target: offers.publicId })
      .returning()
    const inserted = rows[0]
    if (inserted !== undefined) return inserted
  }
  throw internalError("Could not allocate a unique offer link. Try again.")
}

export async function createOffer(
  userId: string,
  input: CreateOfferInput
): Promise<OfferDetail> {
  if ((await countOffersForUser(userId)) >= OFFER_LIMITS.perUser) {
    throw new AppError(
      "LIMIT_REACHED",
      `You can have at most ${OFFER_LIMITS.perUser} offers.`
    )
  }
  const { universeId, password, initiatorContact, ...version } = input
  await assertGameExists(universeId)

  const username = await resolveUsername(userId)
  const passwordHash = await hashOfferPassword(password)
  const now = Date.now()

  const offer = await insertOffer({
    universeId,
    initiatorUserId: userId,
    initiatorUsername: username,
    initiatorContact: initiatorContact ?? null,
    passwordHash,
    status: "open",
    createdAt: now,
    updatedAt: now,
    lastActivityAt: now,
  })

  await db.insert(offerVersions).values({
    ...version,
    paymentNote: version.paymentNote ?? null,
    offerId: offer.id,
    authorUserId: userId,
    authorUsername: username,
    kind: "initial",
    createdAt: now,
  })

  await grantAccess(offer.id, userId, now)

  return buildDetail(offer, userId)
}

export async function lookupOffer(
  userId: string,
  publicId: string
): Promise<OfferLookup> {
  const offer = await loadOffer(publicId)
  const isInitiator = offer.initiatorUserId === userId
  return {
    publicId: offer.publicId,
    universeId: offer.universeId,
    initiatorUserId: offer.initiatorUserId,
    initiatorUsername: offer.initiatorUsername,
    status: offer.status,
    createdAt: offer.createdAt,
    unlocked: isInitiator || (await hasAccessRow(offer.id, userId)),
    isInitiator,
    game: (await getGamesByIds([offer.universeId]))[0] ?? null,
  }
}

export async function unlockOffer(
  userId: string,
  publicId: string,
  password: string
): Promise<OfferDetail> {
  const offer = await loadOffer(publicId)
  if (offer.initiatorUserId !== userId) {
    const verified = await verifyOfferPassword(password, offer.passwordHash)
    if (!verified) throw new AppError("OFFER_LOCKED", "Incorrect password.")
  }
  await grantAccess(offer.id, userId, Date.now())
  return buildDetail(offer, userId)
}

export async function getOfferDetail(
  userId: string,
  publicId: string
): Promise<OfferDetail> {
  const offer = await loadOffer(publicId)
  await requireAccess(offer, userId, Date.now())
  return buildDetail(offer, userId)
}

export async function postCounter(
  userId: string,
  publicId: string,
  input: OfferVersionInput
): Promise<OfferDetail> {
  const offer = await loadOffer(publicId)
  if (offer.status === "accepted" || offer.status === "closed") {
    throw new AppError("OFFER_CLOSED", "This deal is closed for new counters.")
  }
  const now = Date.now()
  await requireAccess(offer, userId, now)
  const versionCount = await db.$count(
    offerVersions,
    eq(offerVersions.offerId, offer.id)
  )
  if (versionCount >= OFFER_LIMITS.versionsPerOffer) {
    throw new AppError(
      "LIMIT_REACHED",
      `A deal can have at most ${OFFER_LIMITS.versionsPerOffer} versions.`
    )
  }

  const username = await resolveUsername(userId)
  const nextStatus = offer.status === "open" ? "countered" : offer.status

  await db.insert(offerVersions).values({
    ...input,
    paymentNote: input.paymentNote ?? null,
    offerId: offer.id,
    authorUserId: userId,
    authorUsername: username,
    kind: "counter",
    createdAt: now,
  })

  return buildDetail(await bumpActivity(offer, nextStatus, now), userId)
}

export async function postMessage(
  userId: string,
  publicId: string,
  body: string
): Promise<OfferMessageView> {
  const offer = await loadOffer(publicId)
  const now = Date.now()
  await requireAccess(offer, userId, now)
  const messageCount = await db.$count(
    offerMessages,
    eq(offerMessages.offerId, offer.id)
  )
  if (messageCount >= OFFER_LIMITS.messagesPerOffer) {
    throw new AppError(
      "LIMIT_REACHED",
      `A deal can have at most ${OFFER_LIMITS.messagesPerOffer} messages.`
    )
  }

  const username = await resolveUsername(userId)
  const inserted = await db
    .insert(offerMessages)
    .values({
      offerId: offer.id,
      authorUserId: userId,
      authorUsername: username,
      body,
      createdAt: now,
    })
    .returning(messageViewColumns)
  const message = inserted[0]
  if (message === undefined) {
    throw internalError("The message could not be saved. Try again.")
  }

  await bumpActivity(offer, offer.status, now)

  return message
}

export async function setOfferStatus(
  userId: string,
  publicId: string,
  status: OfferStatus
): Promise<OfferDetail> {
  const offer = await loadOffer(publicId)
  if (offer.initiatorUserId !== userId) {
    throw forbidden("Only the offer initiator can change the status.")
  }

  const now = Date.now()
  await requireAccess(offer, userId, now)

  return buildDetail(await bumpActivity(offer, status, now), userId)
}

async function visibleOffers(
  userId: string,
  accessibleIds: readonly number[]
): Promise<OfferRow[]> {
  const byId = new Map<number, OfferRow>()
  const initiated = await db
    .select()
    .from(offers)
    .where(eq(offers.initiatorUserId, userId))
  for (const row of initiated) byId.set(row.id, row)
  for (const group of bindChunks(accessibleIds)) {
    const unlocked = await db
      .select()
      .from(offers)
      .where(inArray(offers.id, group))
    for (const row of unlocked) byId.set(row.id, row)
  }
  return [...byId.values()].toSorted(
    (left, right) => right.lastActivityAt - left.lastActivityAt
  )
}

async function latestVersionsFor(
  offerIds: readonly number[]
): Promise<Map<number, OfferVersionView>> {
  const latest = new Map<number, OfferVersionView>()
  for (const group of bindChunks(offerIds)) {
    const rows = await db
      .selectDistinctOn([offerVersions.offerId], {
        offerId: offerVersions.offerId,
        ...versionViewColumns,
      })
      .from(offerVersions)
      .where(inArray(offerVersions.offerId, group))
      .orderBy(offerVersions.offerId, desc(offerVersions.id))
    for (const { offerId, ...view } of rows) latest.set(offerId, view)
  }
  return latest
}

async function versionCountsFor(
  offerIds: readonly number[]
): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  for (const group of bindChunks(offerIds)) {
    const rows = await db
      .select({ offerId: offerVersions.offerId, total: count() })
      .from(offerVersions)
      .where(inArray(offerVersions.offerId, group))
      .groupBy(offerVersions.offerId)
    for (const row of rows) counts.set(row.offerId, row.total)
  }
  return counts
}

async function messageCountsFor(
  offerIds: readonly number[]
): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  for (const group of bindChunks(offerIds)) {
    const rows = await db
      .select({ offerId: offerMessages.offerId, total: count() })
      .from(offerMessages)
      .where(inArray(offerMessages.offerId, group))
      .groupBy(offerMessages.offerId)
    for (const row of rows) counts.set(row.offerId, row.total)
  }
  return counts
}

export async function listOffersForUser(
  userId: string
): Promise<OfferSummary[]> {
  const accessRows = await db
    .select({
      offerId: offerAccess.offerId,
      lastSeenAt: offerAccess.lastSeenAt,
    })
    .from(offerAccess)
    .where(eq(offerAccess.userId, userId))
  const lastSeenByOffer = new Map(
    accessRows.map((row) => [row.offerId, row.lastSeenAt])
  )

  const offerRows = await visibleOffers(userId, [...lastSeenByOffer.keys()])
  if (offerRows.length === 0) return []

  const offerIds = offerRows.map((row) => row.id)
  const [latestVersions, versionCounts, messageCounts, games] =
    await Promise.all([
      latestVersionsFor(offerIds),
      versionCountsFor(offerIds),
      messageCountsFor(offerIds),
      getGamesByIds(offerRows.map((row) => row.universeId)),
    ])
  const gamesByUniverseId = new Map(
    games.map((game) => [game.universeId, game])
  )

  return offerRows.map((row) => {
    const lastSeenAt = lastSeenByOffer.get(row.id)
    return {
      publicId: row.publicId,
      universeId: row.universeId,
      initiatorUserId: row.initiatorUserId,
      initiatorUsername: row.initiatorUsername,
      status: row.status,
      createdAt: row.createdAt,
      lastActivityAt: row.lastActivityAt,
      latestVersion: latestVersions.get(row.id) ?? null,
      versionCount: versionCounts.get(row.id) ?? 0,
      messageCount: messageCounts.get(row.id) ?? 0,
      isInitiator: row.initiatorUserId === userId,
      unread: lastSeenAt === undefined || row.lastActivityAt > lastSeenAt,
      game: gamesByUniverseId.get(row.universeId) ?? null,
    }
  })
}
