import { and, desc, eq, inArray } from "drizzle-orm"

import { createLogger } from "@server/core/logger"
import { objectStoreEnabled, storeObject } from "@server/core/object-store"
import { db } from "@server/db"
import { gameImageArchives } from "@server/db/schema/game-history"
import { downloadThumbnailImage } from "@server/roblox/endpoints"
import type { GameImageKind } from "@shared/games"

const log = createLogger("image-archive")

type ArchiveRow = typeof gameImageArchives.$inferInsert

let archivingDisabledLogged = false

function contentAddress(kind: GameImageKind, bytes: Uint8Array): string {
  const digest = new Bun.CryptoHasher("sha256").update(bytes).digest("hex")
  return `${kind}/${digest}`
}

async function archivedSourceUrls(
  kind: GameImageKind,
  universeIds: readonly number[]
): Promise<Map<number, string>> {
  const rows = await db
    .selectDistinctOn([gameImageArchives.universeId], {
      universeId: gameImageArchives.universeId,
      sourceUrl: gameImageArchives.sourceUrl,
    })
    .from(gameImageArchives)
    .where(
      and(
        eq(gameImageArchives.kind, kind),
        inArray(gameImageArchives.universeId, universeIds)
      )
    )
    .orderBy(gameImageArchives.universeId, desc(gameImageArchives.observedAt))
  return new Map(rows.map((row) => [row.universeId, row.sourceUrl]))
}

async function archiveImage(
  kind: GameImageKind,
  universeId: number,
  sourceUrl: string,
  now: number
): Promise<ArchiveRow | null> {
  const image = await downloadThumbnailImage(sourceUrl)
  if (image === null) return null
  const objectKey = contentAddress(kind, image.bytes)
  try {
    await storeObject(objectKey, image.bytes, image.contentType)
  } catch (error) {
    log.warn("Could not upload a game image to the archive bucket", {
      kind,
      universeId,
      error,
    })
    return null
  }
  return { universeId, kind, observedAt: now, sourceUrl, objectKey }
}

export async function archiveChangedImages(
  kind: GameImageKind,
  urlByUniverseId: ReadonlyMap<number, string>,
  now: number
): Promise<void> {
  if (!objectStoreEnabled) {
    if (!archivingDisabledLogged) {
      log.info(
        "Game image archiving is disabled because no R2 bucket is configured"
      )
      archivingDisabledLogged = true
    }
    return
  }
  if (urlByUniverseId.size === 0) return

  const archived = await archivedSourceUrls(kind, [...urlByUniverseId.keys()])
  const rows: ArchiveRow[] = []
  let failed = 0
  for (const [universeId, sourceUrl] of urlByUniverseId) {
    if (archived.get(universeId) === sourceUrl) continue
    const row = await archiveImage(kind, universeId, sourceUrl, now)
    if (row === null) {
      failed += 1
      continue
    }
    rows.push(row)
  }

  if (rows.length > 0) {
    await db.insert(gameImageArchives).values(rows).onConflictDoNothing()
  }
  if (rows.length > 0 || failed > 0) {
    log.debug("Archived changed game images", {
      kind,
      archived: rows.length,
      failed,
    })
  }
}
