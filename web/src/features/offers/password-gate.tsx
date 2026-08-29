import { useId, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { GameIcon } from "@web/components/shared/game-visuals"
import { PageShell } from "@web/components/shared/page-shell"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@web/components/ui/alert-dialog"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Field, FormError } from "@web/components/ui/field"
import { PasswordInput } from "@web/components/ui/password-input"
import { MAX_OFFER_PASSWORD_LENGTH } from "@web/features/offers/offer-form"
import { useUnlockOffer, type OfferLookup } from "@web/features/offers/queries"
import { apiErrorMessage } from "@web/lib/api/errors"
import { Icons } from "@web/lib/icons"

export function PasswordGate({ lookup }: { lookup: OfferLookup }) {
  const passwordFieldId = useId()
  const [password, setPassword] = useState("")
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const unlock = useUnlockOffer(lookup.publicId)
  const gameName = lookup.game?.name ?? "this game"

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)
    setConfirming(true)
  }

  function unlockOffer() {
    unlock.mutate(
      { password },
      {
        onSuccess: () => {
          setConfirming(false)
          toast.success("Offer unlocked")
        },
        onError: (error) => {
          setConfirming(false)
          setSubmitError(apiErrorMessage(error))
        },
      }
    )
  }

  return (
    <PageShell width="dialog" className="py-12">
      <Card className="gap-4 p-6">
        <div className="flex items-center gap-3">
          <span className="bg-primary/15 text-primary flex size-10 items-center justify-center rounded-xl">
            <Icons.Lock className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Locked offer
            </h1>
            <p className="text-muted text-sm">
              Enter the password the sender shared to view this offer.
            </p>
          </div>
        </div>

        {lookup.game !== null && (
          <div className="flex items-center gap-3 rounded-lg border px-3 py-2">
            <GameIcon
              name={lookup.game.name}
              src={lookup.game.iconUrl}
              className="size-9 shrink-0 text-xs"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{lookup.game.name}</p>
              <p className="text-muted truncate text-xs">
                Offered to {lookup.initiatorUsername}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-3">
          {submitError !== null && <FormError message={submitError} />}
          <Field id={passwordFieldId} label="Offer password">
            <PasswordInput
              id={passwordFieldId}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              maxLength={MAX_OFFER_PASSWORD_LENGTH}
              required
            />
          </Field>
          <Button
            type="submit"
            size="sm"
            icon={<Icons.Key aria-hidden />}
            loading={unlock.isPending}
          >
            Unlock offer
          </Button>
        </form>
      </Card>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm your interest</AlertDialogTitle>
            <AlertDialogDescription>
              {`Please confirm you are interested in selling ${gameName}. Confirming only opens the offer so you can read the terms and reply.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Decline</AlertDialogCancel>
            <Button
              size="sm"
              loading={unlock.isPending}
              onClick={() => unlockOffer()}
            >
              Confirm and open
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
