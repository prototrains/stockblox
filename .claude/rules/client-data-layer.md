---
paths:
  - web/src/app/**
  - web/src/lib/**
  - web/src/features/**
  - web/src/routes/**
  - web/src/main.tsx
---

# Client data layer & routing

- TanStack Query is the data layer. Each feature owns
  `features/<feature>/queries.ts` with `queryOptions` /
  `infiniteQueryOptions` factories and `useMutation` hooks, all
  funneling through `unwrap()` from `lib/api/errors.ts`.
  `features/games/queries.ts` is the shared game data layer and
  `features/game-detail/queries.ts` owns the detail page's derived
  wire vocabulary, so no feature file imports a type out of
  `@server/api/**` or `@server/scores/**` directly. Wire row types are
  derived with `Treaty.Data<typeof client...get>` (through
  `ReturnType<typeof client.api.games>` for parameterized paths),
  never hand-rolled `Awaited<ReturnType<...>>`. Never call `treaty` or
  `fetch` from a component. An infinite query types its page param
  from its own wire cursor (`initialPageParam: null as
  <Page>["nextCursor"]`), not a shared sentinel constant, because
  `null` and `undefined` both mean "no next page" to TanStack.
  Disabled-by-input queries use `skipToken`, not sentinel params.
- Query keys come only from the hierarchical factory in
  `lib/query-keys.ts`; never inline a key array. When a family of keys
  is invalidated as a group, the factory exposes the shared prefix
  beside the leaf and builds the leaf by spreading it, so the two
  cannot drift; invalidate the prefix instead of enumerating siblings
  by hand.
- Cache policy: defaults (staleTime, gcTime, a retry predicate that
  never retries 4xx) live in `app/query-client.ts`; per-feature
  freshness and polling overrides live in that feature's `queries.ts`
  as named constants. No global refetch interval, no preload module,
  no splash screen.
- Every routed page has a `loader` that `ensureQueryData`s its
  critical queries through the router context (`{ queryClient,
  auth }`) and a `pendingComponent` (page skeleton). Page components
  read loader-backed data with `useSuspenseQuery`; the games list uses
  `useInfiniteQuery` with the server keyset cursor. Error chrome is
  router-wide: `defaultErrorComponent: RouteError`
  (`components/shell/route-error.tsx`) owns the whole retry contract
  (reset the query error boundary, reset the router boundary,
  invalidate) and detects chunk-load failures from a stale deploy to
  offer a page reload instead. A route declares its own
  `errorComponent` only to add a page-specific branch (a `NOT_FOUND`
  empty state) and hands the generic case back to
  `<RouteError error reset />`; never re-spell the retry dance.
- Mutations invalidate with awaited `queryClient.invalidateQueries` in
  `onSettled`, naming only the keys the write actually affects and
  leaving `refetchType` at its `"active"` default. When the route
  returns the updated entity, `onSuccess` writes it straight into its
  own cache entry and `onSettled` invalidates only the lists derived
  from it. Optimistic updates roll back via the mutation context.
  Success and failure toasts for a mutation triggered from a menu or
  overlay live in the `useMutation` options, not in
  `mutate(vars, ...)`, because the trigger unmounts before the request
  settles. Many-buttons-one-mutation ambiguity resolves through
  `mutation.variables` (see the client-ui rule).
- Routing is TanStack Router with file-based routes in `src/routes/`.
  A route file contains ONLY the `Route` definition plus a thin page
  component; substantial UI lives in `features/`. `autoCodeSplitting`
  is on, so a route file's only value export is `Route`: exporting
  `component`, `loader`, or any other option pins the route into the
  entry chunk. The one exception is a search-param type the generated
  tree has to name; drop that `export` and `tsc` fails with TS4023.
  The pathless `_authed` layout carries the `AppLayout` shell and the
  auth guard (redirects to `/login?redirect=<attempted href>`);
  `index` redirects to `HOME_ROUTE` from `app/home-route.ts`, a leaf
  module with no imports so route files can read it without cycling
  through the generated tree. Never hand-edit `routeTree.gen.ts`.
  Validate path params in `params.parse`, not in-component guards; a
  detail route that must reset state when its param changes says so
  with `remountDeps`, not a `key` prop. Navigate with
  `<Link>`/`useNavigate`, never manual history manipulation. Prefer
  the updater form for `search`
  (`search: (previous) => ({ ...previous, ... })`) so unrelated params
  survive, and read a single param with `Route.useSearch({ select })`.
- URL state is the source of truth for page state. `/games` holds the
  entire filter + search + sort state in validated search params
  (`features/browse/filter-url.ts`: one parser clamping every field
  against `FILTER_LIMITS`, one `DEFAULT_SEARCH` object feeding both
  the parser and `stripSearchParams` so default-valued URLs stay
  clean); the localStorage echo replays only on a bare `/games`
  navigation, and explicit URLs always win. Other pages keep their
  search schemas next to their feature, and every day-key param is
  checked with `epochMsFromDayKey` so an impossible calendar date is
  dropped rather than sent to the server.
- Boot: `main.tsx` only renders `app/providers.tsx`. `RouterProvider`
  mounts only after Clerk `isLoaded`, so the `_authed` guard always
  reads settled auth; the gate installs the session-token reader into
  the treaty client (`setSessionTokenReader`) before any loader runs,
  and a user change clears the QueryClient and invalidates the
  router.
- Auth flows: account management wraps every Clerk operation in a
  `useMutation`; no busy/try/catch blocks. Clerk failures surface only
  through `features/auth/clerk-errors.ts` (`clerkErrorMessage` for
  toasts, `clerkFormErrorMessage` for inline errors; it returns `null`
  for a cancelled reverification prompt so a cancel shows nothing).
  Clerk resource and signal types are imported from
  `@clerk/react/types`, never re-derived from a hook's return type.
- React Compiler is on: no manual `memo`/`useMemo`/`useCallback`
  except documented opt-outs carrying an `oxlint-disable` directive.
  No setState during render except the sanctioned
  adjust-during-render pattern; effects only synchronize with
  external systems.
