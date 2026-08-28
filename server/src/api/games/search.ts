import { or, sql, type SQL } from "drizzle-orm"
import type { PgColumn } from "drizzle-orm/pg-core"

import { games } from "@server/db/schema/games"

const DESCRIPTION_MIN_TOKEN_LENGTH = 2

interface SearchScope {
  creatorName: boolean
  description: boolean
}

function tokensOf(search: string): string[] {
  return search.split(/\s+/u).filter((token) => token.length > 0)
}

function ilikeContains(column: PgColumn, term: string): SQL {
  const escaped = term.replaceAll(/[\\%_]/g, (match) => `\\${match}`)
  return sql`${column} ilike ${`%${escaped}%`} escape '\\'`
}

function nameFieldCondition(column: PgColumn, tokens: readonly string[]): SQL {
  const clauses = tokens.map((token) => ilikeContains(column, token))
  if (clauses.length === 1) {
    const [single] = clauses
    if (single !== undefined) return single
  }
  return sql`(${sql.join(clauses, sql` and `)})`
}

function tsqueryPrefixExpression(tokens: readonly string[]): string {
  return tokens
    .map((token) => `'${token.replaceAll("\\", "").replaceAll("'", "''")}':*`)
    .join(" & ")
}

function descriptionCondition(tokens: readonly string[]): SQL | null {
  const usable = tokens.filter(
    (token) => token.length >= DESCRIPTION_MIN_TOKEN_LENGTH
  )
  if (usable.length === 0) return null
  return sql`${games.descriptionTsv} @@ to_tsquery('simple', ${tsqueryPrefixExpression(usable)})`
}

export function searchCondition(search: string, scope: SearchScope): SQL {
  const tokens = tokensOf(search)
  const nameCondition = nameFieldCondition(games.name, tokens)
  const widenedConditions: SQL[] = []
  if (scope.creatorName) {
    widenedConditions.push(nameFieldCondition(games.creatorName, tokens))
  }
  if (scope.description) {
    const condition = descriptionCondition(tokens)
    if (condition !== null) widenedConditions.push(condition)
  }
  if (widenedConditions.length === 0) return nameCondition
  return or(nameCondition, ...widenedConditions) ?? nameCondition
}
