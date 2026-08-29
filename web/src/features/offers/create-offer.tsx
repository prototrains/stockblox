import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useId, useState, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"

import { HOME_ROUTE } from "@web/app/home-route"
import { GameIcon } from "@web/components/shared/game-visuals"
import { PageBreadcrumb } from "@web/components/shared/page-breadcrumb"
import { PageHeader } from "@web/components/shared/page-header"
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
import { Button, ButtonLink } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Field, FormError } from "@web/components/ui/field"
import { Input } from "@web/components/ui/input"
import { PasswordInput } from "@web/components/ui/password-input"
import { Skeleton } from "@web/components/ui/skeleton"
import { gameDetailQuery } from "@web/features/game-detail/queries"
import {
  emptyOfferVersionForm,
  generateOfferPassword,
  MAX_OFFER_CONTACT_LENGTH,
  MAX_OFFER_PASSWORD_LENGTH,
  MIN_OFFER_PASSWORD_LENGTH,
  validateOfferVersion,
  type OfferVersionErrors,
} from "@web/features/offers/offer-form"
import { OfferVersionFields } from "@web/features/offers/offer-version-fields"
import { useCreateOffer } from "@web/features/offers/queries"
import { apiErrorMessage } from "@web/lib/api/errors"
import { formatFull } from "@web/lib/format"
import { Icons } from "@web/lib/icons"

function CreateOfferShell({ children }: { children: ReactNode }) {
  return (
    <PageShell width="form">
      <PageBreadcrumb to="/deals" parentLabel="Deals" current="New offer" />
      <PageHeader
        title="Create offer"
        description="Build an acquisition proposal with the price, equity, and terms you want to put on the table."
      />
      {children}
    </PageShell>
  )
}

export function CreateOfferView({ universeId }: { universeId: number | null }) {
  return (
    <CreateOfferShell>
      {universeId === null ? (
        <PickGameNotice />
      ) : (
        <CreateOfferForm universeId={universeId} />
      )}
    </CreateOfferShell>
  )
}

export function CreateOfferPending() {
  return (
    <CreateOfferShell>
      <div className="mt-6 grid gap-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    </CreateOfferShell>
  )
}

function PickGameNotice() {
  return (
    <Card className="mt-6 gap-2 p-5">
      <p className="text-sm font-semibold">Pick a game first</p>
      <p className="text-muted text-sm">
        Offers are scoped to a specific Roblox game. Open the game you'd like to
        acquire and click "Create offer" from there.
      </p>
      <div className="mt-2">
        <ButtonLink
          size="sm"
          icon={<Icons.Gamepad aria-hidden />}
          render={<Link to={HOME_ROUTE} />}
        >
          Browse games
        </ButtonLink>
      </div>
    </Card>
  )
}

function CreateOfferForm({ universeId }: { universeId: number }) {
  const navigate = useNavigate()
  const fieldId = useId()
  const { data: game } = useSuspenseQuery(gameDetailQuery(universeId))
  const create = useCreateOffer()

  const [version, setVersion] = useState(emptyOfferVersionForm)
  const [contact, setContact] = useState("")
  const [password, setPassword] = useState(generateOfferPassword)
  const [errors, setErrors] = useState<OfferVersionErrors>({})
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const title = version.title.trim()
  const heading = title.length > 0 ? title : `Offer for ${game.name}`

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)

    const validation = validateOfferVersion(version)
    setErrors(validation.ok ? {} : validation.errors)

    const passwordTooShort = password.length < MIN_OFFER_PASSWORD_LENGTH
    setPasswordError(
      passwordTooShort
        ? `Use at least ${MIN_OFFER_PASSWORD_LENGTH} characters.`
        : null
    )

    if (!validation.ok || passwordTooShort) return
    setConfirming(true)
  }

  function submitOffer() {
    const validation = validateOfferVersion(version)
    if (!validation.ok) {
      setConfirming(false)
      return
    }
    const initiatorContact = contact.trim()
    create.mutate(
      {
        ...validation.value,
        universeId,
        password,
        ...(initiatorContact.length > 0 ? { initiatorContact } : {}),
      },
      {
        onSuccess: (detail) => {
          setConfirming(false)
          toast.success("Offer created. Share the link with the owner.")
          void navigate({
            to: "/offers/$publicId",
            params: { publicId: detail.publicId },
          })
        },
        onError: (error) => {
          setConfirming(false)
          setSubmitError(apiErrorMessage(error))
        },
      }
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
      <Card className="flex-row items-center gap-3 p-4">
        <GameIcon
          name={game.name}
          src={game.iconUrl}
          className="size-12 shrink-0 text-sm"
        />
        <div className="min-w-0 flex-1">
          <p className="text-muted text-xs select-none">Offer for</p>
          <p className="truncate text-base font-semibold">{heading}</p>
          <p className="text-muted truncate text-xs">
            {game.creatorType === "User"
              ? `@${game.creatorName}`
              : game.creatorName}
            {" · "}
            {formatFull(game.playing)} CCU
          </p>
        </div>
      </Card>

      <Card className="gap-4 p-5">
        <h2 className="text-sm font-semibold tracking-tight">Proposal</h2>
        <OfferVersionFields
          form={version}
          errors={errors}
          onChange={setVersion}
        />
      </Card>

      <Card className="gap-4 p-5">
        <h2 className="text-sm font-semibold tracking-tight">Access</h2>

        <Field
          id={`${fieldId}-contact`}
          label="Contact info (Discord / email, optional)"
        >
          <Input
            id={`${fieldId}-contact`}
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            placeholder="discord: yourtag · email: you@you.com"
            maxLength={MAX_OFFER_CONTACT_LENGTH}
          />
        </Field>

        <Field
          id={`${fieldId}-password`}
          label="Offer password"
          error={passwordError ?? undefined}
          labelAction={
            <button
              type="button"
              onClick={() => setPassword(generateOfferPassword())}
              className="text-muted hover:text-foreground text-xs font-medium select-none"
            >
              Regenerate
            </button>
          }
        >
          <PasswordInput
            id={`${fieldId}-password`}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="off"
            defaultRevealed
            maxLength={MAX_OFFER_PASSWORD_LENGTH}
            className="tabular font-mono"
          />
        </Field>
        <p className="text-muted -mt-2 text-xs">
          Share this password privately with the owner. They'll need it to view
          and respond to the offer.
        </p>
      </Card>

      {submitError !== null && <FormError message={submitError} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted text-xs select-none">
          {version.paymentKind === "robux"
            ? "Robux: agree on transfer via an in-game gamepass purchase."
            : "USD: StockBlox does not move money. Settle off-platform."}
        </p>
        <div className="flex gap-2">
          <ButtonLink variant="outline" size="sm" render={<Link to="/deals" />}>
            Cancel
          </ButtonLink>
          <Button
            type="submit"
            size="sm"
            icon={<Icons.Send aria-hidden />}
            loading={create.isPending}
          >
            Create offer
          </Button>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm your interest</AlertDialogTitle>
            <AlertDialogDescription>
              {`Please confirm you are interested in buying ${game.name}. The owner will see this offer and your terms.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Decline</AlertDialogCancel>
            <Button
              size="sm"
              loading={create.isPending}
              onClick={() => submitOffer()}
            >
              Confirm and send
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}
