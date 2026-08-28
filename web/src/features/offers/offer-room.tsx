import { useUser } from "@clerk/react"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, type ErrorComponentProps } from "@tanstack/react-router"
import { toast } from "sonner"

import type { OfferStatus } from "@shared/deals"
import {
  BackLink,
  PageBreadcrumb,
} from "@web/components/shared/page-breadcrumb"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { RouteError } from "@web/components/shell/route-error"
import { ButtonLink } from "@web/components/ui/button"
import { Skeleton } from "@web/components/ui/skeleton"
import { OfferChatPanel } from "@web/features/offers/offer-chat"
import { OfferHeader } from "@web/features/offers/offer-header"
import { OfferSidebar } from "@web/features/offers/offer-sidebar"
import { OfferVersionsPanel } from "@web/features/offers/offer-versions"
import { PasswordGate } from "@web/features/offers/password-gate"
import {
  offerDetailQuery,
  offerLookupQuery,
  useSetOfferStatus,
} from "@web/features/offers/queries"
import { ApiError, apiErrorMessage } from "@web/lib/api/errors"
import { OFFER_STATUS_LABELS } from "@web/lib/display"
import { Icons } from "@web/lib/icons"

export function OfferRoom({ publicId }: { publicId: string }) {
  const { data: lookup } = useSuspenseQuery(offerLookupQuery(publicId))
  if (!lookup.unlocked) return <PasswordGate lookup={lookup} />
  return <UnlockedOfferRoom publicId={publicId} />
}

function UnlockedOfferRoom({ publicId }: { publicId: string }) {
  const { data: detail } = useSuspenseQuery(offerDetailQuery(publicId))
  const { user } = useUser()
  const setStatus = useSetOfferStatus(publicId)

  const currentUserId = user?.id ?? ""
  const pendingStatus = setStatus.isPending ? setStatus.variables.status : null

  function handleSetStatus(status: OfferStatus) {
    setStatus.mutate(
      { status },
      {
        onSuccess: () => toast.success(`Marked ${OFFER_STATUS_LABELS[status]}`),
        onError: (error) => toast.error(apiErrorMessage(error)),
      }
    )
  }

  return (
    <PageShell width="narrow">
      <PageBreadcrumb to="/deals" parentLabel="Deals" current="Offer room" />

      <OfferHeader
        detail={detail}
        pendingStatus={pendingStatus}
        onSetStatus={handleSetStatus}
      />

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-4">
          <OfferVersionsPanel detail={detail} currentUserId={currentUserId} />
          <OfferChatPanel
            publicId={publicId}
            messages={detail.messages}
            currentUserId={currentUserId}
          />
        </div>
        <aside className="grid gap-4">
          <OfferSidebar detail={detail} />
        </aside>
      </div>
    </PageShell>
  )
}

export function OfferRoomPending() {
  return (
    <PageShell width="narrow">
      <Skeleton className="h-4 w-32" />
      <div className="mt-4 grid gap-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </div>
    </PageShell>
  )
}

export function OfferRoomError({ error, reset }: ErrorComponentProps) {
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return (
      <PageShell width="form">
        <BackLink to="/deals" label="Deals" />
        <div className="mt-6 rounded-xl border">
          <StateView
            icon={Icons.Search}
            title="Offer not found"
            description="The offer link is invalid or has been removed."
            headingLevel={1}
            action={
              <ButtonLink
                size="sm"
                icon={<Icons.ArrowLeft aria-hidden />}
                render={<Link to="/deals" />}
              >
                Back to deals
              </ButtonLink>
            }
          />
        </div>
      </PageShell>
    )
  }

  return <RouteError error={error} reset={reset} />
}
