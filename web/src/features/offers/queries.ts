import { useUser } from "@clerk/react"
import type { Treaty } from "@elysiajs/eden"
import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"

import type { OfferStatus } from "@shared/deals"
import { client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

const OFFER_DETAIL_POLL_MS = 15_000

type OfferRoute = ReturnType<typeof client.api.offers>

export type OfferSummary = Treaty.Data<
  typeof client.api.me.offers.get
>["items"][number]

export type OfferLookup = Treaty.Data<OfferRoute["get"]>

export type OfferDetail = Treaty.Data<OfferRoute["full"]["get"]>

export type OfferVersion = OfferDetail["versions"][number]

export type OfferMessage = OfferDetail["messages"][number]

type OfferCreateInput = NonNullable<
  Parameters<typeof client.api.offers.post>[0]
>

export type OfferCounterInput = NonNullable<
  Parameters<OfferRoute["counter"]["post"]>[0]
>

export function offerListQuery() {
  return queryOptions({
    queryKey: queryKeys.me.offers,
    queryFn: ({ signal }) =>
      unwrap(client.api.me.offers.get({ fetch: { signal } })),
  })
}

export function offerLookupQuery(publicId: string) {
  return queryOptions({
    queryKey: queryKeys.offers.lookup(publicId),
    queryFn: ({ signal }) =>
      unwrap(client.api.offers({ publicId }).get({ fetch: { signal } })),
  })
}

export function offerDetailQuery(publicId: string) {
  return queryOptions({
    queryKey: queryKeys.offers.detail(publicId),
    queryFn: ({ signal }) =>
      unwrap(client.api.offers({ publicId }).full.get({ fetch: { signal } })),
    refetchInterval: OFFER_DETAIL_POLL_MS,
  })
}

function cacheOfferDetail(queryClient: QueryClient, detail: OfferDetail): void {
  queryClient.setQueryData(offerDetailQuery(detail.publicId).queryKey, detail)
}

function invalidateOfferList(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: queryKeys.me.offers })
}

export function useCreateOffer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: OfferCreateInput) =>
      unwrap(client.api.offers.post(input)),
    onSuccess: (detail) => cacheOfferDetail(queryClient, detail),
    onSettled: () => invalidateOfferList(queryClient),
  })
}

export function useUnlockOffer(publicId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (variables: { password: string }) =>
      unwrap(client.api.offers({ publicId }).unlock.post(variables)),
    onSuccess: (detail) => cacheOfferDetail(queryClient, detail),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.offers.lookup(publicId),
      }),
  })
}

export function useCounterOffer(publicId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: OfferCounterInput) =>
      unwrap(client.api.offers({ publicId }).counter.post(input)),
    onSuccess: (detail) => cacheOfferDetail(queryClient, detail),
    onSettled: () => invalidateOfferList(queryClient),
  })
}

export function useSetOfferStatus(publicId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (variables: { status: OfferStatus }) =>
      unwrap(client.api.offers({ publicId }).status.put(variables)),
    onSuccess: (detail) => cacheOfferDetail(queryClient, detail),
    onSettled: () => invalidateOfferList(queryClient),
  })
}

export function useSendOfferMessage(publicId: string) {
  const queryClient = useQueryClient()
  const { user } = useUser()
  const detailKey = offerDetailQuery(publicId).queryKey

  return useMutation({
    mutationFn: (variables: { body: string }) =>
      unwrap(client.api.offers({ publicId }).messages.post(variables)),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: detailKey })
      const previous = queryClient.getQueryData(detailKey)
      queryClient.setQueryData(detailKey, (current) => {
        if (current === undefined) return current
        const pending: OfferMessage = {
          id: -(current.messages.length + 1),
          authorUserId: user?.id ?? "",
          authorUsername: user?.username ?? "You",
          body: variables.body,
          createdAt: Date.now(),
        }
        return { ...current, messages: [...current.messages, pending] }
      })
      return { previous }
    },
    onError: (_error, _variables, onMutateResult) => {
      if (onMutateResult?.previous !== undefined) {
        queryClient.setQueryData(detailKey, onMutateResult.previous)
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: detailKey }),
        invalidateOfferList(queryClient),
      ])
    },
  })
}
