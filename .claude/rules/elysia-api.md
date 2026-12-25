---
paths:
  - server/src/api/**
---

# Elysia API

- Each feature owns `api/<feature>/routes.ts` + `service.ts`; `app.ts`
  only composes plugins and must keep `export type App`. Routes are
  thin: validate with `t`, call the service, return the payload; all
  business logic and DB access lives in the service. Build each plugin
  as one unbroken `new Elysia({ name, prefix })` method chain; never
  reassign or split it (chaining carries the types; named plugins
  dedupe on `name`). Register static paths (like `/stats`) before
  `/:universeId` routes. The whole per-game read surface stays in the
  one `api/games` plugin under `/api/games`; `insightsRoutes` shares
  that prefix so the AI routes stay URL-coherent.
- Auth is the macro in `api/auth.ts`: mount `.use(authMacro)` and
  declare `{ auth: true }`, which resolves the Clerk `userId` onto the
  context; on failure the macro returns `status(401, ...)` from
  `resolve` (Elysia 1.4: `status()`, not `error()`). Verification is
  bearer-only `verifyToken` from `@clerk/backend` (this API is
  cross-origin: no cookies, no handshake), always passing
  `config.clerk.authorizedParties`. Services that need a display name
  call `resolveUsername(userId)`, a TTL-cached lookup in the same
  module. Public surface is exactly `/health` and
  `GET /api/avatars/:userId`; every other route declares auth.
- Services throw `AppError` via the factories in `@server/core/errors`
  (the wire contract types are the type-only `@shared/errors`); the
  global `onError` in `api/lifecycle.ts` is the only place errors
  become envelopes. Routes never try/catch. Reads that miss throw
  `NOT_FOUND`; optional content on an existing resource is a typed
  payload state (`{ status: "none" } | { status: "ready", ... }`),
  never null data.
- TypeBox schemas are the single validation authority and live beside
  their feature routes; genuinely shared shapes come from
  `api/validation.ts`. Schemas trim strings and enforce the real
  business limits; services keep only checks a schema cannot express
  (existence, ownership, state machines). Numeric and length bounds
  live in the owning `@shared` domain module (`OFFER_LIMITS`,
  `FOLDER_LIMITS`) so the route validator and the client form that
  pre-empts it read one definition. Derive request types with
  `Static<>` and response shapes from `$inferSelect`
  (`Pick`/`Omit`); never hand-write a parallel interface beside a
  validator or a row type.
- `filterSnapshotSchema` is pinned to `@shared/filters` by a
  `satisfies FilterSnapshotProperties` mapped type that fails the
  build when the two drift; never drop that constraint to silence an
  error.
- String-literal unions in schemas go through `literalUnion(VALUES)`,
  never `t.UnionEnum`: Elysia's `UnionEnum` injects
  `default: values[0]` and Elysia applies schema defaults to absent
  query and body fields, so an optional enum field would silently
  materialize its first member.
- `api/games` is the one feature that splits past routes + service:
  `service.ts` owns the shared game read model and the sibling modules
  are its queries (read the directory rather than assuming what lives
  where; `schemas.ts` exists so they can name route query types
  without importing `routes.ts`). `toCard` assigns every card field by
  name on purpose: a spread would leak `descriptionTsv` and the
  `*FetchedAt` columns onto the wire.
- Rate limiting is token buckets configured in `config.rateLimits`.
  The one registry lives in `api/lifecycle.ts`, keyed by the same
  names, and the only way to spend from a bucket is
  `enforceRateLimit(limiterName, key, set.headers)`: an IP limiter in
  `onRequest`, two buckets inside the auth macro, and per-feature
  buckets at the top of their handlers. All emit `X-RateLimit-*`
  headers (CORS exposure list: `EXPOSED_RESPONSE_HEADERS`) and throw
  `RATE_LIMITED` with `retryAfterSeconds` details. `httpLifecycle`
  owns the periodic bucket sweep; `main.ts` does not wire it. Routes
  that spend money or shared quota (insights, voice) use
  `enforceSharedRateLimit`, which adds one sitewide bucket on top of
  the per-user one, so many accounts cannot drain the budget together.
- The client address behind the proxy is `cf-connecting-ip`, read only
  when `config.trustProxy` is set. Never read `x-forwarded-for`: the
  caller can prepend anything to it.
- `api/request-guard.ts` runs before any body is parsed: a write
  without a bearer token is a 401, a body over 64 KB is a 400, and the
  two upload routes (listed in `UPLOAD_LIMIT_BYTES`) need a verified
  token and spend the `upload` bucket before the body is read. A new
  upload route must be added to that table. Work that needs a lot of
  memory (image decode, password hashing) goes through
  `runMemoryHeavy`, one task at a time.
- User-scoped routes live under `/api/me` and key all data by the
  Clerk `userId` string (no local users table). User-scoped surrogate
  keys are per-user composite primary keys `(userId, id)`, so a row
  the caller does not own reads as `NOT_FOUND`; there is no
  cross-account namespace to probe.
- There is no public scraping-pipeline API: do not add pipeline,
  keyword, or scraper endpoints.
