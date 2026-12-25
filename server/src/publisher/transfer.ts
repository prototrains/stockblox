import { type SQL, sql } from "drizzle-orm"
import { toSnakeCase } from "drizzle-orm/casing"
import {
  getTableConfig,
  type PgColumn,
  type PgTable,
} from "drizzle-orm/pg-core"

import { db } from "@server/db"
import type { HostedDatabase } from "@server/publisher/hosted"

function columnName(column: PgColumn): string {
  return column.keyAsName ? toSnakeCase(column.name) : column.name
}

function writableColumns(table: PgTable): PgColumn[] {
  return getTableConfig(table).columns.filter(
    (column) => column.generated === undefined
  )
}

function keyColumns(table: PgTable): PgColumn[] {
  const { columns, primaryKeys } = getTableConfig(table)
  const composite = primaryKeys[0]?.columns
  return composite ?? columns.filter((column) => column.primary)
}

function identifierList(names: readonly string[]): SQL {
  return sql.join(
    names.map((name) => sql.identifier(name)),
    sql`, `
  )
}

export function selectList(
  table: PgTable,
  overrides: Readonly<Record<string, SQL>> = {}
): SQL {
  return sql.join(
    writableColumns(table).map((column) => {
      const name = columnName(column)
      const override = overrides[name]
      return override === undefined
        ? sql`${column}`
        : sql`${override} as ${sql.identifier(name)}`
    }),
    sql`, `
  )
}

export async function copyRows(
  hosted: HostedDatabase,
  table: PgTable,
  source: SQL
): Promise<number> {
  const rows = await db.execute<{ payload: string | null; copied: number }>(
    sql`select jsonb_agg(source)::text as payload, count(*)::int as copied
      from (${source}) source`
  )
  const payload = rows[0]?.payload ?? null
  if (payload === null) return 0

  const names = writableColumns(table).map((column) => columnName(column))
  const keys = keyColumns(table).map((column) => columnName(column))
  const assignments = names
    .filter((name) => !keys.includes(name))
    .map(
      (name) => sql`${sql.identifier(name)} = excluded.${sql.identifier(name)}`
    )
  await hosted.execute(
    sql`insert into ${table} (${identifierList(names)})
      select ${identifierList(names)}
      from jsonb_populate_recordset(null::${table}, ${payload}::text::jsonb)
      on conflict (${identifierList(keys)}) do update
      set ${sql.join(assignments, sql`, `)}`
  )
  return rows[0]?.copied ?? 0
}
