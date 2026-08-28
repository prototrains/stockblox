import type { Treaty } from "@elysiajs/eden"
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"

import type { FilterSnapshot } from "@shared/filters"
import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

export type FilterPreset = Treaty.Data<
  typeof client.api.me.presets.get
>["items"][number]

interface PresetInput {
  name: string
  filters: FilterSnapshot
}

export function presetsQuery() {
  return queryOptions({
    queryKey: queryKeys.me.presets,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.presets.get({ fetch: { signal } })),
  })
}

export function useCreatePreset() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PresetInput) =>
      unwrap(client.api.me.presets.post(input)),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.me.presets }),
  })
}

export function useDeletePreset() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (presetId: number) =>
      unwrap(client.api.me.presets({ presetId }).delete()),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.me.presets }),
  })
}
