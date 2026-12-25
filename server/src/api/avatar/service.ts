import { eq } from "drizzle-orm"

import { badRequest, notFound } from "@server/core/errors"
import { createLogger } from "@server/core/logger"
import { runMemoryHeavy } from "@server/core/memory-heavy"
import { db } from "@server/db"
import { userAvatars } from "@server/db/schema/user-avatars"

const AVATAR_DIMENSION = 96
const WEBP_QUALITY = 82
const MAX_DECODED_PIXELS = 25_000_000

const log = createLogger("avatar")

interface StoredAvatar {
  data: Uint8Array<ArrayBuffer>
  updatedAt: number
}

export async function storeAvatar(userId: string, file: File): Promise<number> {
  let webpBytes: Uint8Array
  try {
    webpBytes = await runMemoryHeavy(() =>
      new Bun.Image(file, { maxPixels: MAX_DECODED_PIXELS })
        .resize(AVATAR_DIMENSION, AVATAR_DIMENSION, { fit: "inside" })
        .webp({ quality: WEBP_QUALITY })
        .bytes()
    )
  } catch (error) {
    log.warn("Could not decode the uploaded avatar image", {
      userId,
      fileType: file.type,
      fileSize: file.size,
      error,
    })
    throw badRequest("That image could not be read. Try a smaller one.")
  }
  const avatarData = Buffer.from(webpBytes)
  const updatedAt = Date.now()
  await db
    .insert(userAvatars)
    .values({ userId, avatarData, updatedAt })
    .onConflictDoUpdate({
      target: userAvatars.userId,
      set: { avatarData, updatedAt },
    })
  return updatedAt
}

export async function readAvatar(userId: string): Promise<StoredAvatar> {
  const rows = await db
    .select({
      avatarData: userAvatars.avatarData,
      updatedAt: userAvatars.updatedAt,
    })
    .from(userAvatars)
    .where(eq(userAvatars.userId, userId))
  const stored = rows[0]
  if (stored === undefined) {
    throw notFound("This account has no uploaded avatar.")
  }
  return {
    data: new Uint8Array(stored.avatarData),
    updatedAt: stored.updatedAt,
  }
}
