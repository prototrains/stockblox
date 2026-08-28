import type { Treaty } from "@elysiajs/eden"
import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"

import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

type FolderRoute = ReturnType<typeof client.api.me.folders>

export type FolderSummary = Treaty.Data<
  typeof client.api.me.folders.get
>["items"][number]

export type FolderMeta = Treaty.Data<FolderRoute["games"]["get"]>["folder"]

export type FolderInput = NonNullable<
  Parameters<typeof client.api.me.folders.post>[0]
>

type FolderUpdateInput = FolderInput & { folderId: number }

interface FolderMembershipInput {
  folderId: number
  universeId: number
  member: boolean
}

export function foldersQuery() {
  return queryOptions({
    queryKey: queryKeys.me.folders,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.folders.get({ query: {}, fetch: { signal } })),
  })
}

export function gameFoldersQuery(universeId: number) {
  return queryOptions({
    queryKey: queryKeys.me.gameFolders(universeId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.me.folders.get({ query: { universeId }, fetch: { signal } })
      ),
  })
}

export function folderGamesQuery(folderId: number) {
  return queryOptions({
    queryKey: queryKeys.me.folderGames(folderId),
    queryFn: ({ signal }) =>
      unwrap(
        client.api.me.folders({ folderId }).games.get({ fetch: { signal } })
      ),
  })
}

function invalidateFolderCatalog(queryClient: QueryClient): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.me.folders }),
    queryClient.invalidateQueries({ queryKey: queryKeys.me.allGameFolders }),
  ])
}

export function useCreateFolder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (variables: FolderInput) =>
      unwrap(client.api.me.folders.post(variables)),
    onSettled: () => invalidateFolderCatalog(queryClient),
  })
}

export function useUpdateFolder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ folderId, ...body }: FolderUpdateInput) =>
      unwrap(client.api.me.folders({ folderId }).put(body)),
    onSettled: (_data, _error, variables) =>
      Promise.all([
        invalidateFolderCatalog(queryClient),
        queryClient.invalidateQueries({
          queryKey: queryKeys.me.folderGames(variables.folderId),
        }),
      ]),
  })
}

export function useDeleteFolder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (folderId: number) =>
      unwrap(client.api.me.folders({ folderId }).delete()),
    onSuccess: (_data, folderId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.me.folderGames(folderId),
        exact: true,
      })
    },
    onSettled: () => invalidateFolderCatalog(queryClient),
  })
}

function withMembership(folder: FolderSummary, member: boolean): FolderSummary {
  if (folder.hasGame === member) return folder
  return {
    ...folder,
    hasGame: member,
    count: member ? folder.count + 1 : folder.count - 1,
  }
}

export function useToggleFolderMembership() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ folderId, universeId, member }: FolderMembershipInput) =>
      unwrap(
        member
          ? client.api.me.folders({ folderId }).games({ universeId }).put()
          : client.api.me.folders({ folderId }).games({ universeId }).delete()
      ),
    onMutate: async (variables) => {
      const gameFoldersKey = gameFoldersQuery(variables.universeId).queryKey
      await queryClient.cancelQueries({ queryKey: gameFoldersKey })
      const previousGameFolders = queryClient.getQueryData(gameFoldersKey)
      queryClient.setQueryData(gameFoldersKey, (cached) =>
        cached === undefined
          ? cached
          : {
              ...cached,
              items: cached.items.map((folder) =>
                folder.id === variables.folderId
                  ? withMembership(folder, variables.member)
                  : folder
              ),
            }
      )
      return { previousGameFolders }
    },
    onError: (_error, variables, onMutateResult) => {
      if (onMutateResult?.previousGameFolders !== undefined) {
        queryClient.setQueryData(
          gameFoldersQuery(variables.universeId).queryKey,
          onMutateResult.previousGameFolders
        )
      }
    },
    onSettled: (_data, _error, variables) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.me.gameFolders(variables.universeId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.me.folderGames(variables.folderId),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.me.folders }),
      ]),
  })
}
