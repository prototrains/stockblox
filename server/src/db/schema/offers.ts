import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core"

import { epochMs, robloxId } from "@server/db/schema/columns"
import type {
  OfferPaymentKind,
  OfferStatus,
  OfferVersionKind,
} from "@shared/deals"

export const offers = pgTable(
  "offers",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    publicId: text().notNull(),
    universeId: robloxId().notNull(),
    initiatorUserId: text().notNull(),
    initiatorUsername: text().notNull(),
    initiatorContact: text(),
    passwordHash: text().notNull(),
    status: text().$type<OfferStatus>().notNull().default("open"),
    createdAt: epochMs().notNull(),
    updatedAt: epochMs().notNull(),
    lastActivityAt: epochMs().notNull(),
  },
  (table) => [
    uniqueIndex("offers_public_id_idx").on(table.publicId),
    index("offers_initiator_idx").on(
      table.initiatorUserId,
      table.lastActivityAt
    ),
    index("offers_universe_idx").on(table.universeId, table.lastActivityAt),
  ]
)

export const offerVersions = pgTable(
  "offer_versions",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    offerId: integer()
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    authorUserId: text().notNull(),
    authorUsername: text().notNull(),
    kind: text().$type<OfferVersionKind>().notNull(),
    title: text().notNull(),
    percentage: integer().notNull(),
    paymentKind: text().$type<OfferPaymentKind>().notNull(),
    paymentAmount: integer().notNull(),
    paymentNote: text(),
    provideLiveOps: boolean().notNull(),
    dealInfo: text().notNull(),
    createdAt: epochMs().notNull(),
  },
  (table) => [
    index("offer_versions_offer_idx").on(table.offerId, table.createdAt),
  ]
)

export const offerMessages = pgTable(
  "offer_messages",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    offerId: integer()
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    authorUserId: text().notNull(),
    authorUsername: text().notNull(),
    body: text().notNull(),
    createdAt: epochMs().notNull(),
  },
  (table) => [
    index("offer_messages_offer_idx").on(table.offerId, table.createdAt),
  ]
)

export const offerAccess = pgTable(
  "offer_access",
  {
    offerId: integer()
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    userId: text().notNull(),
    unlockedAt: epochMs().notNull(),
    lastSeenAt: epochMs().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.offerId, table.userId] }),
    index("offer_access_user_idx").on(table.userId, table.lastSeenAt),
  ]
)
