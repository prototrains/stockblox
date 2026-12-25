import { and, count, desc, eq, isNotNull } from "drizzle-orm"
import type { PgColumn } from "drizzle-orm/pg-core"

import {
  assertGameExists,
  getGamesByIds,
  type GameCard,
} from "@server/api/games/service"
import { AppError } from "@server/core/errors"
import { db } from "@server/db"
import { gameAnnotations } from "@server/db/schema/game-annotations"
import type { AcquisitionStatus } from "@shared/deals"

const MAX_LIBRARY_ENTRIES = 2000

export interface LibraryEntry {
  universeId: number
  watched: boolean
  ignored: boolean
  note: string | null
  status: AcquisitionStatus | null
}

export interface DealEntry {
  status: AcquisitionStatus
  game: GameCard
}

type AnnotationState = Pick<
  typeof gameAnnotations.$inferSelect,
  "watchedAt" | "ignoredAt" | "note" | "status"
>

type LibraryUpdate =
  | { field: "watched"; value: boolean }
  | { field: "ignored"; value: boolean }
  | { field: "note"; value: string }
  | { field: "status"; value: AcquisitionStatus | null }

const annotationStateColumns = {
  watchedAt: gameAnnotations.watchedAt,
  ignoredAt: gameAnnotations.ignoredAt,
  note: gameAnnotations.note,
  status: gameAnnotations.status,
}

const CLEARED_STATE: AnnotationState = {
  watchedAt: null,
  ignoredAt: null,
  note: null,
  status: null,
}

function toLibraryEntry(
  universeId: number,
  state: AnnotationState
): LibraryEntry {
  return {
    universeId,
    watched: state.watchedAt !== null,
    ignored: state.ignoredAt !== null,
    note: state.note,
    status: state.status,
  }
}

function applyUpdate(
  state: AnnotationState,
  update: LibraryUpdate,
  now: number
): AnnotationState {
  switch (update.field) {
    case "watched":
      return { ...state, watchedAt: update.value ? now : null }
    case "ignored":
      return { ...state, ignoredAt: update.value ? now : null }
    case "note":
      return { ...state, note: update.value.length > 0 ? update.value : null }
    case "status":
      return { ...state, status: update.value }
    default: {
      const unhandledUpdate: never = update
      throw new Error(
        `Unhandled library update ${JSON.stringify(unhandledUpdate)}`
      )
    }
  }
}

function isClearedState(state: AnnotationState): boolean {
  return (
    state.watchedAt === null &&
    state.ignoredAt === null &&
    state.note === null &&
    state.status === null
  )
}

function requiresIndexedGame(update: LibraryUpdate): boolean {
  switch (update.field) {
    case "watched":
    case "ignored":
      return update.value
    case "note":
      return update.value.length > 0
    case "status":
      return update.value !== null
    default: {
      const unhandledUpdate: never = update
      throw new Error(
        `Unhandled library update ${JSON.stringify(unhandledUpdate)}`
      )
    }
  }
}

export async function updateLibraryEntry(
  userId: string,
  universeId: number,
  update: LibraryUpdate
): Promise<LibraryEntry> {
  if (requiresIndexedGame(update)) await assertGameExists(universeId)
  return db.transaction(async (transaction) => {
    const match = and(
      eq(gameAnnotations.userId, userId),
      eq(gameAnnotations.universeId, universeId)
    )
    const existingRows = await transaction
      .select(annotationStateColumns)
      .from(gameAnnotations)
      .where(match)
      .limit(1)
    const existing = existingRows[0]
    const now = Date.now()
    const state = applyUpdate(existing ?? CLEARED_STATE, update, now)

    if (isClearedState(state)) {
      if (existing !== undefined) {
        await transaction.delete(gameAnnotations).where(match)
      }
      return toLibraryEntry(universeId, state)
    }

    if (existing === undefined) {
      const saved = await transaction
        .select({ value: count() })
        .from(gameAnnotations)
        .where(eq(gameAnnotations.userId, userId))
      if ((saved[0]?.value ?? 0) >= MAX_LIBRARY_ENTRIES) {
        throw new AppError(
          "LIMIT_REACHED",
          `You can save at most ${MAX_LIBRARY_ENTRIES} games.`
        )
      }
    }

    await transaction
      .insert(gameAnnotations)
      .values({ userId, universeId, ...state, updatedAt: now })
      .onConflictDoUpdate({
        target: [gameAnnotations.userId, gameAnnotations.universeId],
        set: { ...state, updatedAt: now },
      })
    return toLibraryEntry(universeId, state)
  })
}

export async function listLibrary(userId: string): Promise<LibraryEntry[]> {
  const rows = await db
    .select({
      universeId: gameAnnotations.universeId,
      ...annotationStateColumns,
    })
    .from(gameAnnotations)
    .where(eq(gameAnnotations.userId, userId))
  return rows.map((row) => toLibraryEntry(row.universeId, row))
}

async function annotatedGames(
  userId: string,
  markedAt: PgColumn
): Promise<GameCard[]> {
  const rows = await db
    .select({ universeId: gameAnnotations.universeId })
    .from(gameAnnotations)
    .where(and(eq(gameAnnotations.userId, userId), isNotNull(markedAt)))
    .orderBy(desc(markedAt))
  return getGamesByIds(rows.map((row) => row.universeId))
}

export async function listWatchlist(userId: string): Promise<GameCard[]> {
  return annotatedGames(userId, gameAnnotations.watchedAt)
}

export async function listIgnored(userId: string): Promise<GameCard[]> {
  return annotatedGames(userId, gameAnnotations.ignoredAt)
}

export async function listDeals(userId: string): Promise<DealEntry[]> {
  const rows = await db
    .select({
      universeId: gameAnnotations.universeId,
      status: gameAnnotations.status,
    })
    .from(gameAnnotations)
    .where(
      and(eq(gameAnnotations.userId, userId), isNotNull(gameAnnotations.status))
    )
    .orderBy(desc(gameAnnotations.updatedAt))
  const gamesByUniverseId = new Map(
    (await getGamesByIds(rows.map((row) => row.universeId))).map((game) => [
      game.universeId,
      game,
    ])
  )
  const entries: DealEntry[] = []
  for (const row of rows) {
    const game = gamesByUniverseId.get(row.universeId)
    if (game !== undefined && row.status !== null) {
      entries.push({ status: row.status, game })
    }
  }
  return entries
}
