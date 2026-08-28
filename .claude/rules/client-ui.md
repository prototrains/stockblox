---
paths:
  - "web/src/**/*.tsx"
  - web/src/index.css
---

# Client UI

Shared primitives live in `web/src/components/`: `ui/` (Base UI
wrappers), `shared/` (app-level pieces), `shell/` (layout). Before
writing UI, check what already exists there and never re-implement it
locally. The component owns the affordance; call sites express intent
(busy, gated, refreshing) and never reach inside to rebuild it. In
particular:

- Every data panel renders through `QueryView`/`StateView`; they carry
  the `refreshing` affordance fed by `isFetching`, and `QueryView`
  takes the empty case as one grouped prop `empty={{ when, view }}`.
- Page width comes from `PageShell`; call sites never override it with
  their own `max-w-*`.
- An image whose source can 404 (game icon, banner, avatar) renders
  through `FallbackImage` (an ordered `sources` list plus a `fallback`
  node); never hand-roll `onError` plus a failed-source state.
- Grids of game cards come from `components/shared/game-grid.tsx`
  (`GameCardGrid`, `GameCardGridSkeleton`, `InfiniteGameCardGrid`).
- Stateful overlay chrome lives in `index.css` as Tailwind utilities:
  `popup-transition` (anchored popups) and `overlay-backdrop` (dialog,
  alert dialog, sheet). The static surface look is spelled inline
  where used. Popup rows share one cva, `popupItemVariants` in
  `components/ui/menu.tsx`, and `menu.tsx` is the one menu module
  serving dropdown and context menus alike; never fork a second row
  recipe or menu copy.

## Tailwind

- One className idiom: `cn` from `@web/lib/utils`. A string constant
  that only holds Tailwind classes is forbidden; inline the classes or
  promote the pattern to a cva variant on the owning component.
- The theme (`web/src/index.css`) defines every color token with a
  literal value: surfaces, text, chrome, brand, and five status hues
  (`success`, `warning`, `info`, `danger`, `prospect`), each with a
  `-bright` step for text and dots. There is one red: `danger` covers
  destructive actions, form errors, and the danger status tone alike.
- Neutral fills and borders are plain white alphas in this dark-only
  app: `bg-white/3` subtle fill, `bg-white/4` field fill, `bg-white/8`
  hover/secondary fill, `bg-white/12` disabled field, `border`
  (global default, white/10), `border-white/15` field borders. Never
  mint a new synonym token for a translucent white.
- Status colors flow only through the tone system
  (`components/shared/tone.tsx`); trend and vote coloring uses
  `text-success`/`text-danger` directly. No ad-hoc palette one-offs.
- Control sizing is plain utilities owned per component (each control
  carries its own cva size axis); there are no `--control-*`
  variables. `text-2xs` and `text-2sm` are the two custom type steps;
  never write `text-[10px]`-style arbitrary font sizes. Icon-only
  buttons are `size` plus the `iconOnly` prop, not a separate size
  name.
- Dark mode only: no light theme, no `prefers-color-scheme`, no
  `dark:` variants.

## Button loading state

Any button whose async work is awaited uses `<Button>`'s own loading
contract: pass `loading`, pass icons via the `icon`/`iconEnd` props
(not as children) so the spinner swaps in place, and keep `disabled`
for orthogonal gating. The button's outer dimensions never change
between idle and loading; labels stay constant; a call site never
renders its own spinner, swaps the label, or hides children manually.
When one mutation backs many buttons, resolve which row is busy from
the mutation's `variables`:

```tsx
<Button
  loading={remove.isPending && remove.variables === entry.id}
  disabled={remove.isPending && remove.variables !== entry.id}
/>
```

For locally-tracked busy state, track identity AND action kind
(`{ id, kind } | null`), not a bare `busyId`.

## Links painted as buttons

A navigation target that looks like a button is `ButtonLink`, never
`<Link className={buttonVariants(...)}>`: it takes the same
`variant`/`size`/`icon`/`iconEnd` props as `Button` and paints them
onto a real link element, keeping link semantics (Base UI's `Button`
stamps `type="button"` or `role="button"` onto whatever it renders).
`buttonVariants` stays internal to `components/ui/`.

## Text labels

No uppercase tracking labels: `uppercase` + `tracking-*` + a tiny font
size is forbidden everywhere, and page-level category tags above a
`PageHeader` are forbidden too. Sub-section labels are plain semibold
prose: `<p className="mb-3 text-sm font-semibold">Section name</p>`.
