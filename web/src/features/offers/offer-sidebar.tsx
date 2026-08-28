import type { ReactNode } from "react"

import { StatusPill } from "@web/components/shared/tone"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Input } from "@web/components/ui/input"
import type { OfferDetail } from "@web/features/offers/queries"
import {
  copyOfferShareLink,
  offerShareUrl,
} from "@web/features/offers/share-link"
import {
  formatOfferAmount,
  OFFER_PAYMENT_LABELS,
  OFFER_STATUS_LABELS,
  OFFER_STATUS_TONES,
} from "@web/lib/display"
import { formatRelativeTime } from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { Icons } from "@web/lib/icons"

export function OfferSidebar({ detail }: { detail: OfferDetail }) {
  const latest = detail.latestVersion
  const now = useNow()

  return (
    <>
      <Card className="gap-3 p-4">
        <h3 className="text-sm font-semibold tracking-tight">Snapshot</h3>
        <dl className="grid gap-2 text-sm">
          <SidebarRow label="Status">
            <StatusPill
              tone={OFFER_STATUS_TONES[detail.status]}
              label={OFFER_STATUS_LABELS[detail.status]}
            />
          </SidebarRow>
          <SidebarRow label="Started by">
            <span className="font-medium">{detail.initiatorUsername}</span>
          </SidebarRow>
          <SidebarRow label="Created">
            {formatRelativeTime(detail.createdAt, now)}
          </SidebarRow>
          <SidebarRow label="Last activity">
            {formatRelativeTime(detail.lastActivityAt, now)}
          </SidebarRow>
          {latest !== null && (
            <>
              <SidebarRow label="Latest amount">
                {formatOfferAmount(latest.paymentKind, latest.paymentAmount)}
              </SidebarRow>
              <SidebarRow label="Payment">
                {OFFER_PAYMENT_LABELS[latest.paymentKind]}
              </SidebarRow>
              <SidebarRow label="Equity">{latest.percentage}%</SidebarRow>
              <SidebarRow label="LiveOps">
                {latest.provideLiveOps ? "Yes" : "No"}
              </SidebarRow>
            </>
          )}
        </dl>
      </Card>

      <Card className="gap-3 p-4">
        <h3 className="text-sm font-semibold tracking-tight">Share</h3>
        <p className="text-muted text-xs">
          Send this link to the other party. They will need the offer password
          to unlock and respond.
        </p>
        <div className="flex items-center gap-2">
          <Input
            value={offerShareUrl(detail.publicId)}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button
            size="sm"
            aria-label="Copy share link"
            onClick={() => copyOfferShareLink(detail.publicId)}
          >
            <Icons.Copy aria-hidden />
          </Button>
        </div>
      </Card>

      {detail.initiatorContact !== null && (
        <Card className="gap-2 p-4">
          <h3 className="text-sm font-semibold tracking-tight">Contact info</h3>
          <p className="text-muted text-xs">From {detail.initiatorUsername}</p>
          <p className="text-sm whitespace-pre-line">
            {detail.initiatorContact}
          </p>
        </Card>
      )}
    </>
  )
}

function SidebarRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted text-xs select-none">{label}</dt>
      <dd className="tabular text-right text-sm">{children}</dd>
    </div>
  )
}
