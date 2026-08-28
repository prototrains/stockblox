import { Link } from "@tanstack/react-router"

import type { OfferStatus } from "@shared/deals"
import { GameIcon } from "@web/components/shared/game-visuals"
import { StatusPill } from "@web/components/shared/tone"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import type { OfferDetail } from "@web/features/offers/queries"
import { copyOfferShareLink } from "@web/features/offers/share-link"
import { OFFER_STATUS_LABELS, OFFER_STATUS_TONES } from "@web/lib/display"
import { formatRelativeTime } from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { Icons } from "@web/lib/icons"

interface OfferHeaderProps {
  detail: OfferDetail
  pendingStatus: OfferStatus | null
  onSetStatus: (status: OfferStatus) => void
}

export function OfferHeader({
  detail,
  pendingStatus,
  onSetStatus,
}: OfferHeaderProps) {
  const { game, latestVersion } = detail
  const now = useNow()
  const statusBusy = pendingStatus !== null

  return (
    <Card className="gap-3 p-5">
      <div className="flex flex-wrap items-start gap-3">
        {game !== null && (
          <GameIcon
            name={game.name}
            src={game.iconUrl}
            className="size-14 shrink-0 text-sm"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate text-lg font-semibold tracking-tight">
              {latestVersion === null ? "Offer" : latestVersion.title}
            </h1>
            <StatusPill
              tone={OFFER_STATUS_TONES[detail.status]}
              label={OFFER_STATUS_LABELS[detail.status]}
            />
          </div>
          {game !== null && (
            <p className="text-muted mt-1 truncate text-sm">
              <Link
                to="/games/$universeId"
                params={{ universeId: game.universeId }}
                className="hover:text-foreground"
              >
                {game.name}
              </Link>
              {" · started by "}
              <span className="text-foreground/80">
                {detail.initiatorUsername}
              </span>
              {" · "}
              {formatRelativeTime(detail.createdAt, now)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => copyOfferShareLink(detail.publicId)}
          >
            <Icons.Share aria-hidden />
            Copy share link
          </Button>
          {detail.isInitiator && detail.status !== "accepted" && (
            <>
              <Button
                size="sm"
                variant="outline"
                icon={<Icons.Check aria-hidden />}
                loading={pendingStatus === "accepted"}
                disabled={statusBusy && pendingStatus !== "accepted"}
                onClick={() => onSetStatus("accepted")}
              >
                Mark accepted
              </Button>
              {detail.status !== "declined" && (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={pendingStatus === "declined"}
                  disabled={statusBusy && pendingStatus !== "declined"}
                  onClick={() => onSetStatus("declined")}
                >
                  Decline
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
