# StockBlox

An acquisition-intelligence dashboard for scouting acquirable Roblox
games. Bun monorepo, three workspaces: `server` (one backend codebase,
three process entrypoints: the Elysia API at `src/main.ts`, the
scraping pipeline at `src/pipeline/main.ts` and the publisher at
`src/publisher/main.ts`), `web` (React SPA on Cloudflare Pages), and
`shared` (pure domain modules used by both). Per-user Clerk accounts;
all workspace data is server-stored and keyed by the Clerk `userId`;
the whole app is behind authentication.

The pipeline collects into its own Postgres on the owner's Mac. The
publisher runs beside it and copies a trimmed set of games to the
hosted Postgres every hour. The API serves only the hosted copy, so
the site stays up when the Mac is off.

Vocabulary:

- "Pipeline" means exactly one thing: the scraping pipeline
  (`server/src/pipeline/`), server-internal, observed only through
  logs. The acquisition workflow feature is called "deals" everywhere.
- "Game" is the only word for a Roblox title, at every layer: tables,
  columns, row types, wire format, and UI copy. "Experience" is retired
  vocabulary; never reintroduce it in code or chrome.

## Absolute rules

- Only `Edit` and `Write` change file contents. No `sed`/`awk`/`perl -i`,
  no PowerShell `-replace`/`Set-Content`/`Out-File`, no scripted regex
  sweeps, no editor bulk find-and-replace. A change across 60 files is
  60 edits.
- Never run `git` (commit, branch, stage, reset, push) unless the user
  explicitly asks in that message.
- No comments in source files; naming and structure carry the meaning.
  Only exceptions: Vite env reference comments and
  `// oxlint-disable-...` directives.
- Descriptive identifiers everywhere. Single-letter names are forbidden
  in every position, including the ones the linter tolerates (`i`,
  `x`). Use `index`, `event`, `value`, `entry`. Only `_` for a
  genuinely unused binding.
- Dark mode only: no light theme, no theme switch, no
  `prefers-color-scheme`.
- `ROBLOSECURITY`, `CLERK_SECRET_KEY`, `DATABASE_URL`, and the other
  API keys are live secrets: they exist only in the gitignored root
  `.env`, are read solely via `config`, and are never logged or
  hardcoded.
- Plain ASCII punctuation only, in any source, UI copy, commit message,
  or doc. Banned: em dash (—), en dash (–), the ellipsis character (…),
  curly quotes (‘ ’ “ ”), Unicode arrows (→), and the minus sign (−).
  Write the ASCII form instead: a hyphen, a colon, or two sentences for
  a dash; `1-12` for a range; `...`; straight `'` and `"`; `->` or a
  word for an arrow. A banned glyph is allowed only when genuinely
  required: a literal the code must match, a regex, or real external or
  user-supplied content. The interpunct `·` stays allowed as a metadata
  separator in UI copy.
- UI copy reads like a person wrote it, never like a model. Every
  user-facing string is short, plain, and direct: no filler, no
  cheerful boilerplate (`Oops!`, `Something went wrong`, `Successfully
  saved!`), no exclamation-mark enthusiasm, no narrating what the user
  just did. Match the terse voice already in the app.

## Working style

- State assumptions before implementing. If multiple interpretations
  exist, present them instead of picking silently; if something is
  unclear, stop and ask. If a simpler approach exists, push back.
- Write the minimum code that solves the problem: no speculative
  features, no abstractions for single-use code, no configurability
  nobody asked for, no error handling for impossible scenarios.
- Turn tasks into verifiable goals and loop until verified: "fix the
  bug" becomes a reproduction, then make it pass.

## Stack

Bun · Elysia · Drizzle ORM over Postgres (postgres.js) · Eden Treaty ·
Clerk · React 19 with the React Compiler · Vite · Tailwind CSS 4 ·
Base UI (shadcn-style primitives in `components/ui/`) · TanStack
Router (file-based) / Query / Virtual · TypeScript (native tsc;
type-aware oxlint rules via tsgolint) · oxlint · oxfmt · knip. Charts
are hand-rolled SVG; no chart library.

## Commands

Always `bun run`, never `npx`/`npm`. From the repo root:

- `bun run dev:server` / `bun run dev:pipeline` / `bun run dev:web`
  (the two backend services are separate processes; both need
  `DATABASE_URL`)
- `bun run --cwd server start:publisher`: the hourly copy to the hosted
  database; also needs `HOSTED_DATABASE_URL`
- `bun run check`: typecheck + lint + format check + knip. Run it
  after any series of changes.
- `bun run typecheck` / `lint` / `format` / `knip`: the individual
  steps
- `bun run build`: production client build (regenerates
  `routeTree.gen.ts`)
- `bun run --cwd server db:generate`: drizzle-kit generate; the full
  migration workflow lives in the drizzle rule. Never
  `drizzle-kit push`.

## Layout

- `server/src`: `config.ts` (sole reader of `Bun.env`), `core/` (pure
  infra, including `errors.ts` and the pg helpers), `db/` (client +
  `schema/` + migrations), `roblox/` (the one outbound Roblox
  gateway), `scores/`, `insights/` (LLM artifacts), `api/` (one
  directory per feature: routes.ts + service.ts; `app.ts` composes
  them), `pipeline/` (standalone scraper process), `publisher/`
  (standalone process that copies games to the hosted database).
- `web/src`: `app/` (providers, query client, router), `routes/`
  (file-based tree; `_authed/` holds the gated pages), `features/`
  (one directory per product surface, each owning its UI and a
  `queries.ts`), `components/` (`ui/` primitives, `shared/` app-level
  pieces, `shell/` layout), `lib/` (treaty client, query keys, hooks,
  formatting).
- `shared/src`: the client-server contract, one module per domain plus
  the pure `time` utilities. A symbol lives here only if it crosses
  the wire or both apps name it. Modules import nothing but other
  `@shared/*` modules (no Bun, no DOM, no DB, no HTTP);
  `shared/tsconfig.json` compiles with no ambient types, so a stray
  Bun or `@server` reference fails `bun run check`.

## Cross-cutting invariants

- Path aliases only: `@server/*`, `@shared/*`, `@web/*`. Relative
  imports are valid only inside generated files.
- Named exports only; no default exports; no barrel files. Every
  export needs an external consumer; knip enforces this.
- Wire format is camelCase end-to-end. Server types reach the client
  only through Eden Treaty (`export type App`); no codegen, no
  translation layer.
- No success envelope: routes return the payload directly. Failures
  are `{ error: { code, message, details? } }` on non-2xx only,
  produced solely by the global `onError`. Services throw `AppError`;
  routes never try/catch.
- Timestamps are epoch milliseconds (integer) everywhere, including
  the DB. ISO strings only at display and external API boundaries.
  `null`, never `""` sentinels.
- One definition per concept: time constants, guards, caches, bind
  chunking, and delays live in `core/` and `@shared/time`; duplicates
  are defects.
- All outbound Roblox traffic goes through `server/src/roblox/`;
  nothing else builds Roblox URLs or headers.
- The games list paginates with keyset cursors (base64
  `(sortKey, universeId)` pairs); no offsets anywhere.

Subsystem rules live in `.claude/rules/` and load automatically when
matching files are read.
