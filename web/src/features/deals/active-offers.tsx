import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { GameIcon } from "@web/components/shared/game-visuals"
import { QueryView } from "@web/components/shared/query-view"
import { StatBlock } from "@web/components/shared/stat-block"
import { StatusPill, ToneDot } from "@web/components/shared/tone"
import { Button, ButtonLink } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import { offerListQuery, type OfferSummary } from "@web/features/offers/queries"
import {
  formatOfferAmount,
  OFFER_PAYMENT_SHORT_LABELS,
  OFFER_STATUS_LABELS,
  OFFER_STATUS_TONES,
} from "@web/lib/display"
import { formatCount, formatRelativeTime } from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { Icons } from "@web/lib/icons"

const SKELETON_CARD_COUNT = 3

export function ActiveOffers() {
  const offers = useQuery(offerListQuery())

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Active offers
          </h2>
          <p className="text-muted mt-1 text-xs">
            Live offer rooms where you've created or joined an offer. Counter
            offers and chat happen here.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            icon={<Icons.Refresh aria-hidden />}
            loading={offers.isFetching}
            onClick={() => {
              void offers.refetch()
            }}
          >
            Refresh
          </Button>
          <ButtonLink
            size="sm"
            icon={<Icons.Plus aria-hidden />}
            render={<Link to="/offers/new" />}
          >
            New offer
          </ButtonLink>
        </div>
      </div>

      <QueryView
        query={offers}
        loading={<ActiveOffersSkeleton />}
        empty={{
          when: (payload) => payload.items.length === 0,
          view: <NoActiveOffers />,
        }}
      >
        {(payload) => (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {payload.items.map((offer) => (
              <OfferCard key={offer.publicId} offer={offer} />
            ))}
          </div>
        )}
      </QueryView>
    </section>
  )
}

function ActiveOffersSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: SKELETON_CARD_COUNT }, (_unused, index) => (
        <Skeleton key={index} className="h-44 rounded-xl" />
      ))}
    </div>
  )
}

function NoActiveOffers() {
  return (
    <Card className="grid gap-2 px-5 py-8 text-center">
      <Icons.Briefcase className="text-muted mx-auto size-8" aria-hidden />
      <p className="text-sm font-medium">No active offers</p>
      <p className="text-muted text-xs">
        Create one from a game page or right here. Each offer becomes a
        password-protected offer room you can share.
      </p>
      <div className="mt-1 flex justify-center">
        <ButtonLink
          size="sm"
          icon={<Icons.Plus aria-hidden />}
          render={<Link to="/offers/new" />}
        >
          Create offer
        </ButtonLink>
      </div>
    </Card>
  )
}

function OfferCard({ offer }: { offer: OfferSummary }) {
  const { game, latestVersion } = offer
  const now = useNow()

  return (
    <Link
      to="/offers/$publicId"
      params={{ publicId: offer.publicId }}
      className="bg-surface focus-visible:ring-ring/50 relative flex flex-col gap-2.5 rounded-xl border p-3 outline-hidden transition-[border-color,box-shadow] hover:border-white/25 focus-visible:ring-3"
    >
      {offer.unread && (
        <>
          <ToneDot
            tone="success"
            className="absolute -top-1 -right-1 size-2.5 ring-2 ring-black/40"
          />
          <span className="sr-only">Updated since you last viewed</span>
        </>
      )}
      <div className="flex items-center gap-2">
        {game === null ? (
          <div className="size-10 shrink-0 rounded-lg bg-white/8" />
        ) : (
          <GameIcon
            name={game.name}
            src={game.iconUrl}
            className="size-10 shrink-0 text-xs"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {latestVersion === null ? "Untitled offer" : latestVersion.title}
          </p>
          <p className="text-muted truncate text-xs">
            {game?.name ?? "Unknown game"}
          </p>
        </div>
        <StatusPill
          tone={OFFER_STATUS_TONES[offer.status]}
          label={OFFER_STATUS_LABELS[offer.status]}
          size="xs"
        />
      </div>

      {latestVersion !== null && (
        <div className="grid grid-cols-3 gap-2">
          <StatBlock
            size="xs"
            surface="muted"
            className="min-w-0 *:truncate"
            label="Amount"
            value={formatOfferAmount(
              latestVersion.paymentKind,
              latestVersion.paymentAmount
            )}
          />
          <StatBlock
            size="xs"
            surface="muted"
            className="min-w-0 *:truncate"
            label="Equity"
            value={`${latestVersion.percentage}%`}
          />
          <StatBlock
            size="xs"
            surface="muted"
            className="min-w-0 *:truncate"
            label="Pay"
            value={OFFER_PAYMENT_SHORT_LABELS[latestVersion.paymentKind]}
          />
        </div>
      )}

      <div className="text-2xs flex items-center justify-between select-none">
        <span className="text-muted">
          {offer.isInitiator ? "You started · " : "Joined · "}
          {formatCount(offer.versionCount, "version")}
          {" · "}
          {formatCount(offer.messageCount, "msg")}
        </span>
        <span className="text-foreground/60">
          {formatRelativeTime(offer.lastActivityAt, now)}
        </span>
      </div>
    </Link>
  )
}
