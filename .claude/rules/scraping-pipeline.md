---
paths:
  - server/src/pipeline/**
  - server/src/roblox/**
  - server/src/scores/**
---

# Scraping pipeline

Discovers and enriches Roblox games, continuously. Server-internal: no
HTTP API, no client UI, observed only through logs. (The acquisition
workflow feature is "deals" and is unrelated.)

- It is its own process (`pipeline/main.ts`, `SERVICE_ROLE=pipeline`),
  deployed beside the api service from the same image; a pipeline
  crash never takes down the HTTP server. Every loop runs under
  `supervisor.ts` (catch, log, back off, restart that loop alone; a
  loop calls `context.markProgress()` to reset its own restart
  backoff). At boot the process waits for the api service to have
  applied migrations (`waitForSchema`); it never migrates itself.
- `scheduler.ts` owns the loop roster; read it rather than assuming
  what runs. Per-concern enrichment definitions live in
  `loops/enrichment.ts`. Database backups are the Coolify Postgres
  resource's job, not application code.
- Scheduling is due-time based, on one table: `discovered_ids` carries
  per-concern `*DueAt` columns, mapped from the concern by the single
  `DUE_FIELDS` table in `store/refresh.ts`, with tier intervals and
  retry/purge policy in `refresh-policy.ts`. Batches select rows with
  due <= now; when nothing is due the loop sleeps until the soonest
  due time. No cursor walks over `*FetchedAt` columns; those stamps on
  `games` are data-quality markers only.
- Failure never stamps success: a null batch response leaves
  fetched-at stamps untouched and applies the concern's retry backoff
  to the batch's due times, so throttling cannot silently decay data
  quality.
- Purge has a grace period (`missingStreak` plus a minimum missing
  age, per `refresh-policy.ts`). The purge cascade is the checked
  `UNIVERSE_SCOPED_TABLES` list, so a new per-universe table is added
  in one place.
- Score invalidation never deletes: discovery sets
  `game_scores.staleAt` only when material inputs changed; the
  pipeline recomputes stale rows continuously and owns the batch
  backfill. The API service persists only the single-game cold-miss
  fill.
- Flat memory is a hard correctness requirement. The dedup set is the
  `discovered_ids` table; the frontier is `scrape_frontier`; both in
  Postgres. A frontier kind reseeds itself whenever its queue drains,
  so there is no boot-time seeding pass. Every iteration loads a
  bounded batch and releases all references; no module-level
  `Set`/`Map`/array may grow over a multi-day run.
- Status numbers are counters, not scans: `stats.ts` owns in-memory
  tallies seeded once at boot and kept exact by `recordStat.*` calls
  inside the store write paths; only slow-moving aggregates re-query,
  periodically, in one `count(*) filter (...)` pass so every number in
  a status tick comes from a single snapshot. `stat_totals` is a
  one-row table; the reader selects it by `STAT_TOTALS_ID`.
- `upsertGames` in `store/games.ts`, driven by the info loop, is the
  single writer of description snapshots and update events, and the
  daily loop prunes every history table so it stays bounded.
  `ccu_samples` holds one row per (game, hour) whose value is the
  highest CCU observed that hour: buckets are seeded insert-if-absent
  by the hourly sweep and raised through `recordCcuObservations` (a
  greatest() upsert), so a fresher observation can only ever raise the
  recorded peak.
- All outbound Roblox traffic goes through `server/src/roblox/`.
  `client.ts` is the one request stack (fetch + retry + schema check)
  and the only builder of Roblox headers, including the authenticated
  one. Endpoint wrappers live in `endpoints.ts`, composites in
  `signals.ts`, including every paged walk, so a loop never hand-rolls
  its own cursor walk or page cap. Every call degrades to
  `null`/empty on failure and logs at `warn`; a single failed call
  never aborts a loop. An aborted slot acquisition reads as a plain
  `false` (`isAbortError` from `core/guards.ts`), so shutdown is never
  logged as a failure.
- `limits.ts` owns everything rate-limit: the `FAMILY_BUDGETS` table
  the `EndpointFamily` union derives from, budgets split by
  `config.serviceRole` so the api and pipeline services together never
  exceed a family budget (never scale either service past one replica
  without revisiting this), and the sliding-window limiters behind
  `acquireRequestSlot`/`penalizeFamily`. Roblox's real limits are
  measured and documented in `docs/roblox-rate-limits.md`, and
  `limits.ts` prices headroom the way that doc does; each family's
  `windowMs` must be the measured window for that endpoint (1s, 30s,
  or 60s), never a generic minute. Roblox sends no usable
  `retry-after`, so a 429 is answered by pausing that family for
  exactly one window.
- The authenticated omni-recommendation source needs
  `config.robloSecurity` and is skipped cleanly when it is unset.
