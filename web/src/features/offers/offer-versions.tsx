import { useState, type FormEvent } from "react"
import { toast } from "sonner"

import { StatBlock } from "@web/components/shared/stat-block"
import { Badge } from "@web/components/ui/badge"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { FormError } from "@web/components/ui/field"
import {
  emptyOfferVersionForm,
  validateOfferVersion,
  type OfferVersionErrors,
} from "@web/features/offers/offer-form"
import { OfferVersionFields } from "@web/features/offers/offer-version-fields"
import {
  useCounterOffer,
  type OfferDetail,
  type OfferVersion,
} from "@web/features/offers/queries"
import { apiErrorMessage } from "@web/lib/api/errors"
import { formatOfferAmount, OFFER_PAYMENT_SHORT_LABELS } from "@web/lib/display"
import { formatCount, formatRelativeTime } from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

interface OfferVersionsPanelProps {
  detail: OfferDetail
  currentUserId: string
}

export function OfferVersionsPanel({
  detail,
  currentUserId,
}: OfferVersionsPanelProps) {
  const [counterOpen, setCounterOpen] = useState(false)
  const versionCount = detail.versions.length
  const canRespond = detail.status !== "accepted" && detail.status !== "closed"

  return (
    <Card className="gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">Offer history</h2>
        <span className="text-muted text-xs select-none">
          {formatCount(versionCount, "version")}
        </span>
      </div>
      <div className="grid gap-3">
        {detail.versions.map((version, index) => (
          <VersionCard
            key={version.id}
            version={version}
            isLatest={index === 0}
            isMine={version.authorUserId === currentUserId}
          />
        ))}
      </div>
      {canRespond && (
        <div className="mt-1">
          {counterOpen ? (
            <CounterOfferForm
              publicId={detail.publicId}
              onClose={() => setCounterOpen(false)}
            />
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCounterOpen(true)}
            >
              <Icons.Plus aria-hidden />
              Counter this offer
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}

interface VersionCardProps {
  version: OfferVersion
  isLatest: boolean
  isMine: boolean
}

function VersionCard({ version, isLatest, isMine }: VersionCardProps) {
  const now = useNow()

  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        isLatest ? "bg-white/3" : "bg-surface"
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="secondary" className="select-none">
          {version.kind === "initial" ? "Initial offer" : "Counter"}
        </Badge>
        {isLatest && (
          <span className="text-success-bright select-none">Latest</span>
        )}
        <span className="text-muted select-none">
          by {isMine ? "you" : version.authorUsername} ·{" "}
          {formatRelativeTime(version.createdAt, now)}
        </span>
      </div>
      <p className="text-sm font-semibold">{version.title}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatBlock label="Equity" value={`${version.percentage}%`} />
        <StatBlock
          label="Amount"
          value={formatOfferAmount(version.paymentKind, version.paymentAmount)}
        />
        <StatBlock
          label="Payment"
          value={OFFER_PAYMENT_SHORT_LABELS[version.paymentKind]}
        />
        <StatBlock
          label="LiveOps"
          value={version.provideLiveOps ? "Yes" : "No"}
        />
      </div>
      {version.paymentNote !== null && (
        <p className="text-muted mt-2 text-xs italic">
          "{version.paymentNote}"
        </p>
      )}
      <p className="text-foreground/80 mt-2 text-sm whitespace-pre-line">
        {version.dealInfo}
      </p>
    </div>
  )
}

function CounterOfferForm({
  publicId,
  onClose,
}: {
  publicId: string
  onClose: () => void
}) {
  const [form, setForm] = useState(emptyOfferVersionForm)
  const [errors, setErrors] = useState<OfferVersionErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const counter = useCounterOffer(publicId)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)
    const validation = validateOfferVersion(form)
    setErrors(validation.ok ? {} : validation.errors)
    if (!validation.ok) return

    counter.mutate(validation.value, {
      onSuccess: () => {
        toast.success("Counter posted")
        onClose()
      },
      onError: (error) => setSubmitError(apiErrorMessage(error)),
    })
  }

  return (
    <form onSubmit={handleSubmit} className="mt-1 rounded-lg border p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Post a counter offer</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
      </div>
      <OfferVersionFields form={form} errors={errors} onChange={setForm} />
      {submitError !== null && (
        <div className="mt-3">
          <FormError message={submitError} />
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button
          type="submit"
          size="sm"
          icon={<Icons.Send aria-hidden />}
          loading={counter.isPending}
        >
          Post counter
        </Button>
      </div>
    </form>
  )
}
