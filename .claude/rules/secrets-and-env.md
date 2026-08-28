---
paths:
  - server/src/config.ts
  - .env.example
  - .gitignore
---

# Secrets & environment

- `server/src/config.ts` is the only reader of `Bun.env`; everything
  else imports `config`. Filesystem paths in config are anchored off
  the server root via `import.meta.dir`, never the process cwd. The
  database is reached only through `DATABASE_URL`; `SERVICE_ROLE`
  (`api` | `pipeline`) tells the process which service it is.
- One `.env` at the repo root serves every workspace: the server loads
  it via `bun --env-file=../.env` and Vite reads it via `envDir` for
  `VITE_*` variables. `.env.example` documents every variable, with
  empty placeholders for the secrets.
- Live secrets: `ROBLOSECURITY`, `CLERK_SECRET_KEY`,
  `BRAVE_SEARCH_API_KEY`, `YUNWU_API_KEY`, and `DATABASE_URL` (it
  carries the Postgres password). They exist only in the gitignored
  root `.env`, never hardcoded, never committed, never logged.
  `VITE_CLERK_PUBLISHABLE_KEY` is public by design.
- The optional secrets degrade cleanly when unset: without
  `ROBLOSECURITY` the authenticated omni-recommendation source is
  skipped; without `BRAVE_SEARCH_API_KEY` web research falls back to
  scraping DuckDuckGo; without `YUNWU_API_KEY` the on-demand insight
  features are unavailable. The rest of the app runs unaffected.
- `CLERK_JWT_KEY` is the PEM verification key from the Clerk
  dashboard, not a credential: it is the public half of the
  session-token signing pair. It is optional; supplying it makes
  token verification networkless.
- `.gitignore` must keep covering `.env` and `logs/`. Database backups
  are the Coolify Postgres resource's job, not files in this repo.
