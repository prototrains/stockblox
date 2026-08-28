import { and, eq } from "drizzle-orm"

import { assertGameExists, requireGameRow } from "@server/api/games/service"
import { readString } from "@server/core/guards"
import { db } from "@server/db"
import {
  contactLookups,
  type ContactLookupPayload,
  type ContactLookupSocial,
} from "@server/db/schema/contact-lookups"
import type { games } from "@server/db/schema/games"
import {
  getGameSocialLinks,
  getGroupProfile,
  getGroupSocialLinks,
  getUserProfile,
  getUserPromotionChannels,
} from "@server/roblox/endpoints"
import type {
  PromotionChannelsResponse,
  SocialLinksResponse,
} from "@server/roblox/schemas"
import { DAY_MS } from "@shared/time"

const CONTACT_CACHE_TTL_MS = 7 * DAY_MS

const DISCORD_INVITE_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/([A-Za-z0-9-]+)/gi

type GameRow = typeof games.$inferSelect
type SocialLinkSource = ContactLookupSocial["source"]

type ContactPayload =
  | { status: "none" }
  | { status: "ready"; fetchedAtMs: number; payload: ContactLookupPayload }

function collectDiscordInvites(texts: readonly (string | null)[]): string[] {
  const invites = new Set<string>()
  for (const text of texts) {
    if (text === null) continue
    for (const match of text.matchAll(DISCORD_INVITE_PATTERN)) {
      const code = match[1]
      if (code !== undefined && code.length > 0) {
        invites.add(`https://discord.gg/${code}`)
      }
    }
  }
  return [...invites]
}

function socialsFromLinks(
  response: SocialLinksResponse | null,
  source: Extract<SocialLinkSource, "game-social-links" | "group-social-links">
): ContactLookupSocial[] {
  if (response === null) return []
  const socials: ContactLookupSocial[] = []
  for (const entry of response.data) {
    const type = readString(entry.type)
    const url = readString(entry.url)
    if (type === null || url === null) continue
    socials.push({ type, url, source })
  }
  return socials
}

function socialsFromPromotionChannels(
  response: PromotionChannelsResponse | null
): ContactLookupSocial[] {
  if (response === null) return []
  const channels: [string, string | null | undefined][] = [
    ["Facebook", response.facebook],
    ["Twitter", response.twitter],
    ["YouTube", response.youtube],
    ["Twitch", response.twitch],
    ["Guilded", response.guilded],
  ]
  const socials: ContactLookupSocial[] = []
  for (const [platform, rawUrl] of channels) {
    const url = readString(rawUrl)
    if (url === null) continue
    socials.push({ type: platform, url, source: "promotion-channels" })
  }
  return socials
}

function dedupSocials(
  socials: readonly ContactLookupSocial[]
): ContactLookupSocial[] {
  const seen = new Set<string>()
  const unique: ContactLookupSocial[] = []
  for (const social of socials) {
    const key = `${social.type}|${social.url}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(social)
  }
  return unique
}

function devforumUrlFor(
  creatorType: GameRow["creatorType"],
  creatorName: string,
  ownerUsername: string | null
): string | null {
  if (creatorType === "User" && creatorName.length > 0) {
    return `https://devforum.roblox.com/u/${creatorName}`
  }
  if (ownerUsername !== null && ownerUsername.length > 0) {
    return `https://devforum.roblox.com/u/${ownerUsername}`
  }
  return null
}

interface CreatorProfile {
  displayName: string | null
  ownerUserId: number | null
  ownerUsername: string | null
  socials: ContactLookupSocial[]
  descriptions: (string | null)[]
}

async function loadGroupCreator(
  creatorId: number,
  creatorName: string
): Promise<CreatorProfile> {
  const [groupProfile, groupSocials] = await Promise.all([
    getGroupProfile(creatorId),
    getGroupSocialLinks(creatorId),
  ])
  const socials = socialsFromLinks(groupSocials, "group-social-links")
  const descriptions: (string | null)[] = [groupProfile?.description ?? null]
  const displayName =
    groupProfile === null
      ? null
      : (readString(groupProfile.name) ?? creatorName)
  const ownerUserId = groupProfile?.owner?.userId ?? null
  let ownerUsername = readString(groupProfile?.owner?.username)

  if (ownerUserId !== null && ownerUserId > 0) {
    const [ownerProfile, ownerChannels] = await Promise.all([
      getUserProfile(ownerUserId),
      getUserPromotionChannels(ownerUserId),
    ])
    ownerUsername = readString(ownerProfile?.name) ?? ownerUsername
    descriptions.push(ownerProfile?.description ?? null)
    socials.push(...socialsFromPromotionChannels(ownerChannels))
  }

  return { displayName, ownerUserId, ownerUsername, socials, descriptions }
}

async function loadUserCreator(
  creatorId: number,
  creatorName: string
): Promise<CreatorProfile> {
  const [userProfile, channels] = await Promise.all([
    getUserProfile(creatorId),
    getUserPromotionChannels(creatorId),
  ])
  return {
    displayName:
      userProfile === null
        ? null
        : (readString(userProfile.displayName) ?? creatorName),
    ownerUserId: null,
    ownerUsername: null,
    socials: socialsFromPromotionChannels(channels),
    descriptions: [userProfile?.description ?? null],
  }
}

function loadCreatorProfile(game: GameRow): Promise<CreatorProfile> {
  if (game.creatorId <= 0) {
    return Promise.resolve({
      displayName: null,
      ownerUserId: null,
      ownerUsername: null,
      socials: [],
      descriptions: [],
    })
  }
  if (game.creatorType === "Group") {
    return loadGroupCreator(game.creatorId, game.creatorName)
  }
  return loadUserCreator(game.creatorId, game.creatorName)
}

async function fetchPayload(game: GameRow): Promise<ContactLookupPayload> {
  const [creator, gameSocialLinks] = await Promise.all([
    loadCreatorProfile(game),
    getGameSocialLinks(game.universeId),
  ])
  const gameSocials = socialsFromLinks(gameSocialLinks, "game-social-links")

  return {
    creatorId: game.creatorId,
    creatorType: game.creatorType,
    creatorName: game.creatorName,
    displayName: creator.displayName,
    ownerUserId: creator.ownerUserId,
    ownerUsername: creator.ownerUsername,
    socials: dedupSocials([...creator.socials, ...gameSocials]),
    discordInvites: collectDiscordInvites([
      ...creator.descriptions,
      game.description,
    ]),
    devforumUrl: devforumUrlFor(
      game.creatorType,
      game.creatorName,
      creator.ownerUsername
    ),
  }
}

export async function getContact(
  userId: string,
  universeId: number
): Promise<ContactPayload> {
  await assertGameExists(universeId)
  const rows = await db
    .select()
    .from(contactLookups)
    .where(
      and(
        eq(contactLookups.userId, userId),
        eq(contactLookups.universeId, universeId)
      )
    )
  const row = rows[0]
  if (row === undefined) return { status: "none" }
  if (Date.now() - row.fetchedAt > CONTACT_CACHE_TTL_MS) {
    return { status: "none" }
  }
  return { status: "ready", fetchedAtMs: row.fetchedAt, payload: row.payload }
}

export async function refreshContact(
  userId: string,
  universeId: number
): Promise<ContactPayload> {
  const game = await requireGameRow(universeId)
  const payload = await fetchPayload(game)
  const fetchedAt = Date.now()
  await db
    .insert(contactLookups)
    .values({ userId, universeId, fetchedAt, payload })
    .onConflictDoUpdate({
      target: [contactLookups.userId, contactLookups.universeId],
      set: { fetchedAt, payload },
    })
  return { status: "ready", fetchedAtMs: fetchedAt, payload }
}
