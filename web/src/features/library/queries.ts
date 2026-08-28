import type { Treaty } from "@elysiajs/eden"
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query"

import type { AcquisitionStatus } from "@shared/deals"
import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

type LibraryPayload = Treaty.Data<typeof client.api.me.library.get>

type WatchlistPayload = Treaty.Data<typeof client.api.me.watchlist.get>

type LibraryEntry = LibraryPayload["items"][number]

const LIBRARY_MUTATION_SCOPE = { id: "me-library" }

export function libraryQuery() {
  return queryOptions({
    queryKey: queryKeys.me.library,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.library.get({ fetch: { signal } })),
  })
}

export function watchlistQuery() {
  return queryOptions({
    queryKey: queryKeys.me.watchlist,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.watchlist.get({ fetch: { signal } })),
  })
}

export function ignoredQuery() {
  return queryOptions({
    queryKey: queryKeys.me.ignored,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.ignored.get({ fetch: { signal } })),
  })
}

export function useGameAnnotation(universeId: number) {
  const annotation = useQuery({
    ...libraryQuery(),
    select: (payload: LibraryPayload) =>
      payload.items.find((item) => item.universeId === universeId) ?? null,
  })
  const entry = annotation.data ?? null

  return {
    isWatched: entry?.watched ?? false,
    isIgnored: entry?.ignored ?? false,
    note: entry?.note ?? null,
    status: entry?.status ?? null,
    isLoaded: !annotation.isPending,
  }
}

function withEntry(
  cached: LibraryPayload | undefined,
  entry: LibraryEntry
): LibraryPayload | undefined {
  if (cached === undefined) return undefined
  const known = cached.items.some(
    (item) => item.universeId === entry.universeId
  )
  return {
    items: known
      ? cached.items.map((item) =>
          item.universeId === entry.universeId ? entry : item
        )
      : [...cached.items, entry],
  }
}

function withPatchedEntry(
  cached: LibraryPayload | undefined,
  universeId: number,
  patch: Partial<LibraryEntry>
): LibraryPayload | undefined {
  if (cached === undefined) return undefined
  const existing = cached.items.find((item) => item.universeId === universeId)
  const base: LibraryEntry = existing ?? {
    universeId,
    watched: false,
    ignored: false,
    note: null,
    status: null,
  }
  return withEntry(cached, { ...base, ...patch })
}

function withoutWatchedGame(
  cached: WatchlistPayload | undefined,
  universeId: number
): WatchlistPayload | undefined {
  if (cached === undefined) return undefined
  return {
    items: cached.items.filter((game) => game.universeId !== universeId),
  }
}

interface WatchVariables {
  universeId: number
  watched: boolean
}

interface IgnoreVariables {
  universeId: number
  ignored: boolean
}

interface StatusVariables {
  universeId: number
  status: AcquisitionStatus | null
}

interface NoteVariables {
  universeId: number
  note: string
}

interface AnnotationFeedback {
  onSuccess: (entry: LibraryEntry) => void
  onError: () => void
}

interface AnnotationMutation<Variables extends { universeId: number }> {
  request: (variables: Variables) => Promise<LibraryEntry>
  patch: (variables: Variables) => Partial<LibraryEntry>
  derivedKeys: readonly QueryKey[]
  feedback: AnnotationFeedback
}

interface AnnotationSnapshot {
  library: LibraryPayload | undefined
  watchlist: WatchlistPayload | undefined
  droppedFromWatchlist: boolean
}

function useAnnotationMutation<Variables extends { universeId: number }>({
  request,
  patch,
  derivedKeys,
  feedback,
}: AnnotationMutation<Variables>) {
  const queryClient = useQueryClient()
  const libraryKey = libraryQuery().queryKey
  const watchlistKey = watchlistQuery().queryKey

  return useMutation({
    scope: LIBRARY_MUTATION_SCOPE,
    mutationFn: request,
    onMutate: async (variables): Promise<AnnotationSnapshot> => {
      const changes = patch(variables)
      const droppedFromWatchlist = changes.watched === false
      await queryClient.cancelQueries({ queryKey: libraryKey })
      if (droppedFromWatchlist) {
        await queryClient.cancelQueries({ queryKey: watchlistKey })
      }

      const library = queryClient.getQueryData(libraryKey)
      const watchlist = droppedFromWatchlist
        ? queryClient.getQueryData(watchlistKey)
        : undefined

      queryClient.setQueryData(libraryKey, (cached) =>
        withPatchedEntry(cached, variables.universeId, changes)
      )
      if (droppedFromWatchlist) {
        queryClient.setQueryData(watchlistKey, (cached) =>
          withoutWatchedGame(cached, variables.universeId)
        )
      }
      return { library, watchlist, droppedFromWatchlist }
    },
    onSuccess: (entry) => {
      queryClient.setQueryData(libraryKey, (cached) => withEntry(cached, entry))
      feedback.onSuccess(entry)
    },
    onError: (_error, _variables, snapshot) => {
      if (snapshot !== undefined) {
        queryClient.setQueryData(libraryKey, snapshot.library)
        if (snapshot.droppedFromWatchlist) {
          queryClient.setQueryData(watchlistKey, snapshot.watchlist)
        }
      }
      feedback.onError()
    },
    onSettled: () =>
      Promise.all(
        derivedKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey })
        )
      ),
  })
}

export function useToggleWatch(feedback: AnnotationFeedback) {
  return useAnnotationMutation({
    request: ({ universeId, watched }: WatchVariables) =>
      unwrap(
        watched
          ? client.api.me.library({ universeId }).watch.put()
          : client.api.me.library({ universeId }).watch.delete()
      ),
    patch: ({ watched }) => ({ watched }),
    derivedKeys: [queryKeys.me.watchlist],
    feedback,
  })
}

export function useToggleIgnore(feedback: AnnotationFeedback) {
  return useAnnotationMutation({
    request: ({ universeId, ignored }: IgnoreVariables) =>
      unwrap(
        ignored
          ? client.api.me.library({ universeId }).ignore.put()
          : client.api.me.library({ universeId }).ignore.delete()
      ),
    patch: ({ ignored }) => ({ ignored }),
    derivedKeys: [queryKeys.me.ignored, queryKeys.games.lists],
    feedback,
  })
}

export function useSetStatus(feedback: AnnotationFeedback) {
  return useAnnotationMutation({
    request: ({ universeId, status }: StatusVariables) =>
      unwrap(
        status === null
          ? client.api.me.library({ universeId }).status.delete()
          : client.api.me.library({ universeId }).status.put({ status })
      ),
    patch: ({ status }) => ({ status }),
    derivedKeys: [queryKeys.me.deals],
    feedback,
  })
}

export function useSetNote(feedback: AnnotationFeedback) {
  const queryClient = useQueryClient()
  const libraryKey = libraryQuery().queryKey

  return useMutation({
    scope: LIBRARY_MUTATION_SCOPE,
    mutationFn: ({ universeId, note }: NoteVariables) =>
      unwrap(client.api.me.library({ universeId }).note.put({ note })),
    onSuccess: (entry) => {
      queryClient.setQueryData(libraryKey, (cached) => withEntry(cached, entry))
      feedback.onSuccess(entry)
    },
    onError: feedback.onError,
  })
}
