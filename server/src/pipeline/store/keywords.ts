import { asc, desc, eq, gte, inArray, sql } from "drizzle-orm"

import { bindChunks, runWrite } from "@server/core/pg"
import { db } from "@server/db"
import { keywords } from "@server/db/schema/keywords"
import { SEED_KEYWORDS } from "@server/pipeline/store/seed-keywords"

const KEYWORD_MIN_LENGTH = 2
const KEYWORD_MAX_LENGTH = 50
const KEYWORD_CAP = 50_000
const KEYWORD_ALLOWED_PATTERN =
  /^[\p{Script=Latin}\p{N}\s'&!.,:%+#/@$*()[\]?"-]+$/u
const KEYWORD_CONTENT_PATTERN = /[\p{L}\p{N}]/u
const KEYWORD_GIBBERISH_PATTERN = /[bcdfghjklmnpqrstvwxz]{5,}/
const KEYWORD_MAX_WORD_LENGTH = 25

const keywordYield = sql`(${keywords.newResults} * 1.0) / ${keywords.timesUsed}`

export interface KeywordSeedLimits {
  unused: number
  topYield: number
  stale: number
}

function normalizeKeyword(term: string): string {
  return term.trim().toLowerCase().replaceAll(/\s+/g, " ")
}

function isUsableKeyword(term: string): boolean {
  if (term.length < KEYWORD_MIN_LENGTH || term.length > KEYWORD_MAX_LENGTH) {
    return false
  }
  if (!KEYWORD_ALLOWED_PATTERN.test(term)) return false
  if (!KEYWORD_CONTENT_PATTERN.test(term)) return false
  if (KEYWORD_GIBBERISH_PATTERN.test(term)) return false
  return term.split(" ").every((word) => word.length <= KEYWORD_MAX_WORD_LENGTH)
}

export async function addKeywords(terms: readonly string[]): Promise<number> {
  const normalized = [
    ...new Set(terms.map(normalizeKeyword).filter(isUsableKeyword)),
  ]
  if (normalized.length === 0) return 0

  const addedAt = Date.now()
  let inserted = 0
  for (const termChunk of bindChunks(normalized)) {
    inserted += await runWrite(
      db
        .insert(keywords)
        .values(termChunk.map((term) => ({ term, addedAt })))
        .onConflictDoNothing()
    )
  }
  return inserted
}

export async function seedKeywordsIfEmpty(): Promise<number> {
  if ((await db.$count(keywords)) > 0) return 0
  return addKeywords(SEED_KEYWORDS)
}

export async function recordKeywordYield(
  term: string,
  totalResults: number,
  freshResults: number
): Promise<void> {
  await db
    .update(keywords)
    .set({
      lastUsedAt: Date.now(),
      timesUsed: sql`${keywords.timesUsed} + 1`,
      totalResults: sql`${keywords.totalResults} + ${totalResults}`,
      newResults: sql`${keywords.newResults} + ${freshResults}`,
    })
    .where(eq(keywords.term, term))
}

export async function keywordSeedTerms(
  limits: KeywordSeedLimits
): Promise<string[]> {
  const [unused, topYield, stale] = await Promise.all([
    db
      .select({ term: keywords.term })
      .from(keywords)
      .where(eq(keywords.timesUsed, 0))
      .orderBy(asc(keywords.addedAt))
      .limit(limits.unused),
    db
      .select({ term: keywords.term })
      .from(keywords)
      .where(gte(keywords.timesUsed, 1))
      .orderBy(desc(keywordYield), desc(keywords.totalResults))
      .limit(limits.topYield),
    db
      .select({ term: keywords.term })
      .from(keywords)
      .where(gte(keywords.timesUsed, 1))
      .orderBy(asc(keywords.lastUsedAt))
      .limit(limits.stale),
  ])
  return [...new Set([...unused, ...topYield, ...stale].map((row) => row.term))]
}

export async function pruneKeywords(): Promise<number> {
  const total = await db.$count(keywords)
  if (total <= KEYWORD_CAP) return 0
  return runWrite(
    db.delete(keywords).where(
      inArray(
        keywords.term,
        db
          .select({ term: keywords.term })
          .from(keywords)
          .where(gte(keywords.timesUsed, 1))
          .orderBy(asc(keywordYield), asc(keywords.lastUsedAt))
          .limit(total - KEYWORD_CAP)
      )
    )
  )
}
