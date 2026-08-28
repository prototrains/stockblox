---
paths:
  - web/src/lib/api/**
  - server/src/api/app.ts
  - tsconfig.base.json
  - web/tsconfig.app.json
  - shared/**
---

# Eden Treaty bridge

- The client gets fully-typed API access with no codegen:
  `web/src/lib/api/client.ts` does `treaty<App>(...)`, importing
  `type { App }` from `@server/api/app`; the client's TypeScript
  program compiles the server source directly. Two load-bearing
  tsconfig facts make this work; if Treaty types degrade after a
  tsconfig change, suspect these first:
  1. `web/tsconfig.app.json` `include`s `../server/src` and
     `../shared/src`, so server and shared files are part of the
     client program.
  2. `tsconfig.base.json` and `web/tsconfig.app.json` redirect
     `elysia` to `server/node_modules/elysia`, so client and server
     resolve one Elysia type identity. Without this, Treaty inference
     collapses to `never`.
- `server/src/api/app.ts` must keep `export type App = typeof app`,
  and `app` must be one unbroken Elysia method chain; breaking the
  chain breaks inference.
- Treaty paths chain from the route tree:
  `client.api.games({ universeId }).ccu.get(...)`. A call resolves to
  `{ data, error, status }`. Path params use their real names: the
  game param is `universeId`, never a bare `id`.
- Every feature call goes through the single `unwrap()` in
  `lib/api/errors.ts`: it returns `.data` on success and otherwise
  throws `ApiError` built from the error envelope (a non-envelope
  non-2xx maps to `INTERNAL`; transport failure to the client-only
  `NETWORK` code). Never touch `.data`/`.error` directly in feature
  code, and never string-match server error messages; branch on
  `ApiError.code`. The `declare module "@tanstack/react-query"`
  registration makes `ApiError` the default error type; it is a
  default, not a guarantee: a mutation that calls Clerk instead of the
  API throws Clerk's own error types, so hooks wrapping Clerk calls
  spell out `useMutation<TData, Error, TVariables>` and read failures
  only through `features/auth/clerk-errors.ts`, never through
  `ApiError.code`.
- The `client` const keeps its explicit `Treaty.Create<App>`
  annotation: Eden's inferred type references non-exported internals
  that a composite project cannot name. Server response interfaces
  referenced by route plugins must stay exported for the same reason.
- There is no raw `fetch` in the client. Uploads go through Treaty too
  (Eden switches to `multipart/form-data` when a body field holds a
  `File`). The one URL the app builds by hand is the `<img>` source
  `GET /api/avatars/:userId`, via `API_URL` from `lib/api/client.ts`.
