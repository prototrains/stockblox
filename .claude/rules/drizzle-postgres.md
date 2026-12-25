---
paths:
  - server/src/db/**
  - server/src/api/**/service.ts
  - server/src/pipeline/**
  - server/src/scores/**
  - server/drizzle/**
---

# Drizzle + Postgres

- Drizzle runs over postgres.js (`drizzle-orm/postgres-js`); every
  query is async. Await every chain: an unawaited read never executes
  and an unawaited write is a silent no-op. There is no
  `.get()`/`.all()`/`.run()`; a select resolves to a row array (take
  `rows[0]` for one row), writes resolve to a result with `count`.
- `db` (from `@server/db`) is one pool per process; the api and
  pipeline services each hold their own against the same database. The
  pool parses `int8` as a JS number (everything in this schema fits in
  a safe integer), so raw `count(*)`/`sum(...)` fragments come back as
  numbers. `closeDatabase()` only on shutdown. Session timeouts are
  set per role on the connection: the api role takes a
  `statement_timeout` and a short
  `idle_in_transaction_session_timeout`; the pipeline role runs
  unbounded bulk writes (`statement_timeout` explicitly `0`) but keeps
  the idle-in-transaction timeout; the migration connection runs
  untimed.
- Schema is the single source of truth: one table module per domain in
  `db/schema/*.ts`, discovered by drizzle-kit's folder scan. There is
  no aggregating barrel and `db` is built without a schema map, so
  `db.query.*` does not exist; import each table from its own module.
  `casing: "snake_case"` maps camelCase TS fields to snake_case
  columns. `db/schema/columns.ts` owns the int8-as-number column
  kinds: `robloxId()`, `largeCount()`, and `epochMs()` (every
  millisecond timestamp); they all overflow `integer` and fit in a
  safe integer. JSON is `jsonb().$type<T>()`; floats are
  `doublePrecision()`. Enum-likes are `text().$type<Union>()` with an
  `as const` array beside the type: wire-crossing vocab lives in its
  `@shared` domain module, pipeline-only vocab in the schema module
  that owns the column. Row types come from `$inferSelect`. NULL,
  never `""` sentinels.
- Write helpers live in `core/pg.ts`: `runWrite()` awaits a write and
  returns its affected-row count, `bindChunks()` keeps
  `inArray`/bulk-insert lists under the 65534 bind-parameter limit,
  and `caseByKey()` builds keyed CASE updates. `caseByKey` casts every
  branch to the target column's own SQL type; the cast cannot be
  dropped, because a CASE of all-unknown parameters resolves to
  `text`. `core/pg.ts` also owns the `Transaction` alias for the
  handle `db.transaction` hands its callback; never redeclare it
  locally.
- Dialect notes: upserts use
  `onConflictDoUpdate`/`onConflictDoNothing` with `excluded.*`;
  two-argument max/min is `greatest()`/`least()`; autoincrement is
  `generatedByDefaultAsIdentity()`.
- Every table keyed by universe must be registered in
  `UNIVERSE_SCOPED_TABLES` (`db/schema/universe-scoped.ts`), the
  checked purge-cascade list, and must be reachable by `universe_id`
  through an index: either the primary key leads with it or the table
  carries a `<table>_universe_idx`. The one exception is
  `published_games`, the publisher's record of what it sent: a purged
  game must stay in it until the publisher has removed the hosted copy.
- Append-only sample and history tables: the primary key
  `(entity, time)` serves every read, including `order by time desc`
  (Postgres scans a btree backward for free), so never add a second
  index repeating those columns. The only extra index is a plain
  `(time)` one for the retention prune.
- Search: `games.descriptionTsv` is a stored generated `tsvector`
  column (config `simple`) with a GIN index; name and creator name
  carry `gin_trgm_ops` trigram indexes that accelerate
  `ilike '%term%'`. `api/games/search.ts` builds all search SQL.
- Migrations live in `server/drizzle/` and are applied only by the api
  service at startup; the pipeline waits for the schema instead of
  migrating. Plain `bun run --cwd server db:generate` is for additive
  changes; column renames, data conversions, and type changes on live
  data are hand-written SQL scaffolded with
  `db:generate -- --custom --name=<name>`. Never `drizzle-kit push`.
  Never drop user or pipeline data; conversions carry rows forward.
