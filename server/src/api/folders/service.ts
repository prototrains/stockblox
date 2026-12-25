import { and, asc, count, desc, eq, max } from "drizzle-orm"

import {
  assertGameExists,
  getGamesByIds,
  type GameCard,
} from "@server/api/games/service"
import { AppError, internalError, notFound } from "@server/core/errors"
import { runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { folderItems, folders } from "@server/db/schema/folders"

const MAX_FOLDERS_PER_USER = 100
const MAX_FOLDER_ITEMS = 1000
const MAX_FOLDER_ITEMS_PER_USER = 2000

type FolderRow = typeof folders.$inferSelect

export interface FolderMeta extends Pick<
  FolderRow,
  "id" | "name" | "color" | "createdAt" | "updatedAt"
> {
  count: number
}

export interface FolderSummary extends FolderMeta {
  hasGame: boolean
}

export interface FolderGames {
  folder: FolderMeta
  games: GameCard[]
}

function toMeta(row: FolderRow, itemCount: number): FolderMeta {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    count: itemCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

async function requireFolder(
  userId: string,
  folderId: number
): Promise<FolderRow> {
  const rows = await db
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), eq(folders.id, folderId)))
  const row = rows[0]
  if (row === undefined) throw notFound(`No folder with id ${folderId}.`)
  return row
}

async function countItems(userId: string, folderId: number): Promise<number> {
  const rows = await db
    .select({ value: count() })
    .from(folderItems)
    .where(
      and(eq(folderItems.userId, userId), eq(folderItems.folderId, folderId))
    )
  return rows[0]?.value ?? 0
}

export async function listFolders(
  userId: string,
  universeId: number | undefined
): Promise<FolderSummary[]> {
  const rows = await db
    .select({
      id: folders.id,
      name: folders.name,
      color: folders.color,
      count: count(folderItems.universeId),
      createdAt: folders.createdAt,
      updatedAt: folders.updatedAt,
    })
    .from(folders)
    .leftJoin(
      folderItems,
      and(
        eq(folderItems.userId, folders.userId),
        eq(folderItems.folderId, folders.id)
      )
    )
    .where(eq(folders.userId, userId))
    .groupBy(
      folders.userId,
      folders.id,
      folders.name,
      folders.color,
      folders.createdAt,
      folders.updatedAt
    )
    .orderBy(asc(folders.name))

  const memberFolderIds = new Set<number>()
  if (universeId !== undefined) {
    const memberRows = await db
      .select({ folderId: folderItems.folderId })
      .from(folderItems)
      .where(
        and(
          eq(folderItems.userId, userId),
          eq(folderItems.universeId, universeId)
        )
      )
    for (const memberRow of memberRows) memberFolderIds.add(memberRow.folderId)
  }

  return rows.map((row) =>
    Object.assign(row, { hasGame: memberFolderIds.has(row.id) })
  )
}

export async function createFolder(
  userId: string,
  name: string,
  color: string | undefined
): Promise<FolderMeta> {
  return db.transaction(async (transaction) => {
    const existingRows = await transaction
      .select({ total: count(), highestId: max(folders.id) })
      .from(folders)
      .where(eq(folders.userId, userId))
    const existing = existingRows[0]
    if ((existing?.total ?? 0) >= MAX_FOLDERS_PER_USER) {
      throw new AppError(
        "LIMIT_REACHED",
        `You can create at most ${MAX_FOLDERS_PER_USER} folders.`
      )
    }
    const now = Date.now()
    const inserted = await transaction
      .insert(folders)
      .values({
        userId,
        id: (existing?.highestId ?? 0) + 1,
        name,
        color,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    const row = inserted[0]
    if (row === undefined) {
      throw internalError("The folder could not be created. Try again.")
    }
    return toMeta(row, 0)
  })
}

export async function updateFolder(
  userId: string,
  folderId: number,
  name: string,
  color: string | undefined
): Promise<FolderMeta> {
  const updated = await db
    .update(folders)
    .set({ name, color, updatedAt: Date.now() })
    .where(and(eq(folders.userId, userId), eq(folders.id, folderId)))
    .returning()
  const row = updated[0]
  if (row === undefined) throw notFound(`No folder with id ${folderId}.`)
  return toMeta(row, await countItems(userId, folderId))
}

export async function deleteFolder(
  userId: string,
  folderId: number
): Promise<void> {
  const removed = await runWrite(
    db
      .delete(folders)
      .where(and(eq(folders.userId, userId), eq(folders.id, folderId)))
  )
  if (removed === 0) throw notFound(`No folder with id ${folderId}.`)
}

export async function getFolderGames(
  userId: string,
  folderId: number
): Promise<FolderGames> {
  const row = await requireFolder(userId, folderId)
  const items = await db
    .select({ universeId: folderItems.universeId })
    .from(folderItems)
    .where(
      and(eq(folderItems.userId, userId), eq(folderItems.folderId, folderId))
    )
    .orderBy(desc(folderItems.addedAt))
  return {
    folder: toMeta(row, items.length),
    games: await getGamesByIds(items.map((item) => item.universeId)),
  }
}

export async function addToFolder(
  userId: string,
  folderId: number,
  universeId: number
): Promise<FolderSummary> {
  const row = await requireFolder(userId, folderId)
  await assertGameExists(universeId)
  const itemCount = await countItems(userId, folderId)
  if (itemCount >= MAX_FOLDER_ITEMS) {
    throw new AppError(
      "LIMIT_REACHED",
      `A folder can hold at most ${MAX_FOLDER_ITEMS} games.`
    )
  }
  const totalItems = await db.$count(
    folderItems,
    eq(folderItems.userId, userId)
  )
  if (totalItems >= MAX_FOLDER_ITEMS_PER_USER) {
    throw new AppError(
      "LIMIT_REACHED",
      `Your folders can hold at most ${MAX_FOLDER_ITEMS_PER_USER} games in total.`
    )
  }
  const added = await runWrite(
    db
      .insert(folderItems)
      .values({ userId, folderId, universeId, addedAt: Date.now() })
      .onConflictDoNothing()
  )
  return { ...toMeta(row, itemCount + added), hasGame: true }
}

export async function removeFromFolder(
  userId: string,
  folderId: number,
  universeId: number
): Promise<FolderSummary> {
  const row = await requireFolder(userId, folderId)
  await db
    .delete(folderItems)
    .where(
      and(
        eq(folderItems.userId, userId),
        eq(folderItems.folderId, folderId),
        eq(folderItems.universeId, universeId)
      )
    )
  return { ...toMeta(row, await countItems(userId, folderId)), hasGame: false }
}
