---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---

# Code style

- Imports: static declarations only; dynamic `import(...)` is
  forbidden (`import.meta.*` access is fine). Exactly four groups, one
  blank line between groups, each sorted alphabetically by full
  specifier (tooling does not enforce this; you do): runtime built-ins
  (`node:*`, `bun:*`), third-party packages, path aliases in the order
  `@server/*` `@shared/*` `@web/*`, relative (generated files only).
  When one specifier has both value and type imports, merge them into
  one statement with inline `type` modifiers; `import type { ... }`
  only when every binding from that specifier is type-only.
- Exports: named only; no default exports (route files export only
  `Route`; page components stay unexported). No barrel files; import
  from the concrete module. Export a symbol only if another file
  consumes it; knip fails `bun run check` on dead exports, dead files,
  and unused dependencies.
- Naming: single-letter identifiers are forbidden in every position
  (loop counters, callback params, destructured params), including
  those the linter allows. Use `event`, `index`, `entry`, `value`,
  `error`. Only `_` for a genuinely unused binding. A function passed
  to an `on*` prop is named `handle*` or written inline, so
  `onClick={someAction}` becomes `onClick={() => someAction()}`.
- Types: derive, do not re-declare: client wire types come from Eden
  Treaty inference, server row types from `$inferSelect`, request
  types from `Static<typeof schema>`. Discriminated unions over
  optional field bags. `satisfies` for config objects. No `any`; no
  non-null assertions outside definite assignment.
- JSX text uses the literal ASCII `'` and `"`, never
  `&apos;`/`&quot;` entities: an entity in the middle of a sentence
  hides what the user actually sees (`react/no-unescaped-entities` is
  off for exactly this reason).
- Comments: none, except Vite env reference comments and
  `// oxlint-disable-...` directives.
