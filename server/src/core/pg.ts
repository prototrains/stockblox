import { type SQL, sql } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

import type { db } from "@server/db"

const BIND_CHUNK_SIZE = 1000

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export function bindChunks<Item>(items: readonly Item[]): Item[][] {
  const chunks: Item[][] = []
  for (let start = 0; start < items.length; start += BIND_CHUNK_SIZE) {
    chunks.push(items.slice(start, start + BIND_CHUNK_SIZE))
  }
  return chunks
}

export function idSet(ids: readonly number[]): SQL {
  return sql`(select unnest(${`{${ids.join(",")}}`}::bigint[]))`
}

export async function runWrite(
  statement: PromiseLike<{ count: number }>
): Promise<number> {
  const { count } = await statement
  return count
}

export function caseByKey(
  keyColumn: AnyPgColumn,
  targetColumn: AnyPgColumn,
  keys: readonly number[],
  valueOf: (key: number) => number | string
): SQL {
  const targetType = sql.raw(targetColumn.getSQLType())
  const branches = keys.map(
    (key) => sql`when ${key} then ${valueOf(key)}::${targetType}`
  )
  return sql`case ${keyColumn} ${sql.join(branches, sql` `)} end`
}
