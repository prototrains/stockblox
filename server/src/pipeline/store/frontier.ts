import { eq, inArray } from "drizzle-orm"

import { bindChunks, runWrite, type Transaction } from "@server/core/pg"
import { db } from "@server/db"
import {
  scrapeFrontier,
  type FrontierKind,
} from "@server/db/schema/scrape-frontier"
import { recordStat } from "@server/pipeline/stats"

const MAX_TOKEN_LENGTH = 512

export interface FrontierRow {
  id: number
  token: string
  depth: number
}

function usableTokens(tokens: readonly string[]): string[] {
  return [
    ...new Set(
      tokens
        .map((token) => token.trim())
        .filter((token) => token.length > 0 && token.length <= MAX_TOKEN_LENGTH)
    ),
  ]
}

async function insertTokens(
  transaction: Transaction,
  kind: FrontierKind,
  tokens: readonly string[],
  depth: number
): Promise<number> {
  const enqueuedAt = Date.now()
  let inserted = 0
  for (const tokenChunk of bindChunks(tokens)) {
    inserted += await runWrite(
      transaction
        .insert(scrapeFrontier)
        .values(tokenChunk.map((token) => ({ kind, token, depth, enqueuedAt })))
        .onConflictDoNothing()
    )
  }
  return inserted
}

export async function nextFrontierBatch(
  kind: FrontierKind,
  limit: number
): Promise<FrontierRow[]> {
  return db
    .select({
      id: scrapeFrontier.id,
      token: scrapeFrontier.token,
      depth: scrapeFrontier.depth,
    })
    .from(scrapeFrontier)
    .where(eq(scrapeFrontier.kind, kind))
    .orderBy(scrapeFrontier.depth, scrapeFrontier.id)
    .limit(limit)
}

export async function enqueueFrontier(
  kind: FrontierKind,
  tokens: readonly string[],
  depth: number
): Promise<void> {
  const uniqueTokens = usableTokens(tokens)
  if (uniqueTokens.length === 0) return
  const inserted = await db.transaction((transaction) =>
    insertTokens(transaction, kind, uniqueTokens, depth)
  )
  recordStat.frontierEnqueued(kind, inserted)
}

export async function discardFrontierRows(
  kind: FrontierKind,
  rowIds: readonly number[]
): Promise<void> {
  if (rowIds.length === 0) return
  const removed = await db.transaction(async (transaction) => {
    let removedInTransaction = 0
    for (const idChunk of bindChunks(rowIds)) {
      removedInTransaction += await runWrite(
        transaction
          .delete(scrapeFrontier)
          .where(inArray(scrapeFrontier.id, idChunk))
      )
    }
    return removedInTransaction
  })
  recordStat.frontierDiscarded(kind, removed)
}

export async function pendingFrontierCount(
  kind: FrontierKind
): Promise<number> {
  return db.$count(scrapeFrontier, eq(scrapeFrontier.kind, kind))
}

export async function reseedFrontier(
  kind: FrontierKind,
  seedTokens: readonly string[]
): Promise<void> {
  const uniqueTokens = usableTokens(seedTokens)
  if (uniqueTokens.length === 0) return
  const inserted = await db.transaction(async (transaction) => {
    await transaction
      .delete(scrapeFrontier)
      .where(eq(scrapeFrontier.kind, kind))
    return insertTokens(transaction, kind, uniqueTokens, 0)
  })
  recordStat.frontierReseeded(kind, inserted)
}
