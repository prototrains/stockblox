import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router"

import { gameDetailQuery } from "@web/features/game-detail/queries"
import {
  CreateOfferPending,
  CreateOfferView,
} from "@web/features/offers/create-offer"

export interface NewOfferSearch {
  universeId?: number
}

function readUniverseId(raw: unknown): number | undefined {
  const universeId = typeof raw === "string" ? Number(raw) : raw
  if (typeof universeId !== "number") return undefined
  return Number.isSafeInteger(universeId) && universeId > 0
    ? universeId
    : undefined
}

export const Route = createFileRoute("/_authed/offers/new")({
  validateSearch: (raw: NewOfferSearch & SearchSchemaInput): NewOfferSearch => {
    const universeId = readUniverseId(raw.universeId)
    return universeId === undefined ? {} : { universeId }
  },
  loaderDeps: ({ search }) => ({ universeId: search.universeId }),
  loader: async ({ context: { queryClient }, deps }) => {
    if (deps.universeId !== undefined) {
      await queryClient.ensureQueryData(gameDetailQuery(deps.universeId))
    }
  },
  pendingComponent: CreateOfferPending,
  component: CreateOfferPage,
})

function CreateOfferPage() {
  const universeId = Route.useSearch({ select: (search) => search.universeId })
  return <CreateOfferView universeId={universeId ?? null} />
}
