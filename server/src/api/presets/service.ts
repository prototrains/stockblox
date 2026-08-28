import { and, asc, count, eq, max } from "drizzle-orm"

import { AppError, internalError, notFound } from "@server/core/errors"
import { runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { filterPresets } from "@server/db/schema/filter-presets"
import type { FilterSnapshot } from "@shared/filters"

const MAX_PRESETS_PER_USER = 100

export type FilterPresetView = Pick<
  typeof filterPresets.$inferSelect,
  "id" | "name" | "filters" | "createdAt" | "updatedAt"
>

const presetViewColumns = {
  id: filterPresets.id,
  name: filterPresets.name,
  filters: filterPresets.filters,
  createdAt: filterPresets.createdAt,
  updatedAt: filterPresets.updatedAt,
}

export async function listPresets(userId: string): Promise<FilterPresetView[]> {
  return db
    .select(presetViewColumns)
    .from(filterPresets)
    .where(eq(filterPresets.userId, userId))
    .orderBy(asc(filterPresets.name))
}

export async function createPreset(
  userId: string,
  name: string,
  filters: FilterSnapshot
): Promise<FilterPresetView> {
  return db.transaction(async (transaction) => {
    const existingRows = await transaction
      .select({ total: count(), highestId: max(filterPresets.id) })
      .from(filterPresets)
      .where(eq(filterPresets.userId, userId))
    const existing = existingRows[0]
    if ((existing?.total ?? 0) >= MAX_PRESETS_PER_USER) {
      throw new AppError(
        "LIMIT_REACHED",
        `You can save at most ${MAX_PRESETS_PER_USER} filter presets.`
      )
    }
    const now = Date.now()
    const inserted = await transaction
      .insert(filterPresets)
      .values({
        userId,
        id: (existing?.highestId ?? 0) + 1,
        name,
        filters,
        createdAt: now,
        updatedAt: now,
      })
      .returning(presetViewColumns)
    const row = inserted[0]
    if (row === undefined) {
      throw internalError("The filter preset could not be saved. Try again.")
    }
    return row
  })
}

export async function deletePreset(
  userId: string,
  presetId: number
): Promise<void> {
  const removed = await runWrite(
    db
      .delete(filterPresets)
      .where(
        and(eq(filterPresets.userId, userId), eq(filterPresets.id, presetId))
      )
  )
  if (removed === 0) {
    throw notFound(`No filter preset with id ${presetId}.`)
  }
}
