import { createFileRoute } from "@tanstack/react-router"

import {
  OfferRoom,
  OfferRoomError,
  OfferRoomPending,
} from "@web/features/offers/offer-room"
import {
  offerDetailQuery,
  offerLookupQuery,
} from "@web/features/offers/queries"

const OFFER_PUBLIC_ID_PATTERN = /^[0-9A-Za-z]{14}$/

export const Route = createFileRoute("/_authed/offers/$publicId")({
  params: {
    parse: ({ publicId }) =>
      OFFER_PUBLIC_ID_PATTERN.test(publicId) ? { publicId } : false,
  },
  loader: async ({ context: { queryClient }, params }) => {
    const lookup = await queryClient.ensureQueryData(
      offerLookupQuery(params.publicId)
    )
    if (lookup.unlocked) {
      await queryClient.ensureQueryData(offerDetailQuery(params.publicId))
    }
  },
  remountDeps: ({ params }) => params.publicId,
  pendingComponent: OfferRoomPending,
  errorComponent: OfferRoomError,
  component: OfferRoomPage,
})

function OfferRoomPage() {
  const { publicId } = Route.useParams()
  return <OfferRoom publicId={publicId} />
}
