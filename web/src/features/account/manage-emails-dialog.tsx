import type { UserResource } from "@clerk/react/types"
import { useState } from "react"
import { toast } from "sonner"

import { Badge } from "@web/components/ui/badge"
import { Button } from "@web/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@web/components/ui/dialog"
import { Field, FormError } from "@web/components/ui/field"
import { Input } from "@web/components/ui/input"
import {
  useAddEmailAddress,
  useRemoveEmailAddress,
  useSetPrimaryEmailAddress,
  useVerifyEmailAddress,
} from "@web/features/account/queries"
import { StatusPill } from "@web/components/shared/tone"
import {
  clerkErrorMessage,
  clerkFormErrorMessage,
} from "@web/features/auth/clerk-errors"
import { Icons } from "@web/lib/icons"

type EmailView =
  | { step: "list" }
  | { step: "enter"; emailAddress: string }
  | { step: "verify"; emailAddress: string; emailAddressId: string }

interface PendingEmail {
  emailAddress: string
  emailAddressId: string
}

interface ManageEmailsDialogProps {
  user: UserResource
  open: boolean
  onOpenChange: (open: boolean) => void
}

function viewDescription(view: EmailView): string {
  switch (view.step) {
    case "list":
      return "Used for verification and account recovery."
    case "enter":
      return "We will send a verification code to this address."
    case "verify":
      return `Enter the code sent to ${view.emailAddress}.`
    default: {
      const unhandled: never = view
      throw new Error(`Unhandled email view ${JSON.stringify(unhandled)}`)
    }
  }
}

export function ManageEmailsDialog({
  user,
  open,
  onOpenChange,
}: ManageEmailsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <ManageEmails user={user} />
      </DialogContent>
    </Dialog>
  )
}

function ManageEmails({ user }: { user: UserResource }) {
  const [view, setView] = useState<EmailView>({ step: "list" })

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {view.step === "list" ? "Email addresses" : "Add email address"}
        </DialogTitle>
        <DialogDescription>{viewDescription(view)}</DialogDescription>
      </DialogHeader>

      {view.step === "list" && (
        <EmailList
          user={user}
          onAddEmail={() => setView({ step: "enter", emailAddress: "" })}
        />
      )}

      {view.step === "enter" && (
        <AddEmailForm
          user={user}
          initialEmailAddress={view.emailAddress}
          onBack={() => setView({ step: "list" })}
          onSent={(pending) => setView({ step: "verify", ...pending })}
        />
      )}

      {view.step === "verify" && (
        <VerifyEmailForm
          user={user}
          emailAddressId={view.emailAddressId}
          onBack={() =>
            setView({ step: "enter", emailAddress: view.emailAddress })
          }
          onVerified={() => {
            toast.success("Email added")
            setView({ step: "list" })
          }}
        />
      )}
    </>
  )
}

function EmailList({
  user,
  onAddEmail,
}: {
  user: UserResource
  onAddEmail: () => void
}) {
  const setPrimary = useSetPrimaryEmailAddress(user)
  const removeEmail = useRemoveEmailAddress(user)
  const actionPending = setPrimary.isPending || removeEmail.isPending

  return (
    <div className="grid gap-2">
      {user.emailAddresses.map((entry) => {
        const isPrimary = user.primaryEmailAddressId === entry.id
        const isVerified = entry.verification.status === "verified"
        const settingPrimary =
          setPrimary.isPending && setPrimary.variables === entry.id
        const removing =
          removeEmail.isPending && removeEmail.variables === entry.id

        return (
          <div
            key={entry.id}
            className="flex items-center gap-2.5 rounded-lg bg-white/3 px-3 py-2"
          >
            <span className="min-w-0 flex-1 truncate text-sm">
              {entry.emailAddress}
            </span>
            {isPrimary && <Badge variant="secondary">Primary</Badge>}
            {!isVerified && <StatusPill tone="warning" label="Unverified" />}
            {!isPrimary && isVerified && (
              <Button
                variant="ghost"
                size="xs"
                loading={settingPrimary}
                disabled={actionPending && !settingPrimary}
                onClick={() =>
                  setPrimary.mutate(entry.id, {
                    onSuccess: () => toast.success("Primary email updated"),
                    onError: (error) => toast.error(clerkErrorMessage(error)),
                  })
                }
              >
                Make primary
              </Button>
            )}
            {!isPrimary && (
              <Button
                variant="ghost"
                size="xs"
                iconOnly
                aria-label={`Remove ${entry.emailAddress}`}
                loading={removing}
                disabled={actionPending && !removing}
                onClick={() =>
                  removeEmail.mutate(entry.id, {
                    onSuccess: () => toast.success("Email removed"),
                    onError: (error) => toast.error(clerkErrorMessage(error)),
                  })
                }
              >
                <Icons.Trash aria-hidden />
              </Button>
            )}
          </div>
        )
      })}
      <Button
        variant="outline"
        size="sm"
        className="mt-1 justify-self-start"
        onClick={onAddEmail}
        icon={<Icons.Plus aria-hidden />}
      >
        Add email
      </Button>
    </div>
  )
}

function AddEmailForm({
  user,
  initialEmailAddress,
  onBack,
  onSent,
}: {
  user: UserResource
  initialEmailAddress: string
  onBack: () => void
  onSent: (pending: PendingEmail) => void
}) {
  const [emailAddress, setEmailAddress] = useState(initialEmailAddress)
  const addEmail = useAddEmailAddress(user)

  const failure = clerkFormErrorMessage(addEmail.error)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const trimmed = emailAddress.trim()
        addEmail.mutate(trimmed, {
          onSuccess: (emailAddressId) =>
            onSent({ emailAddress: trimmed, emailAddressId }),
        })
      }}
      className="grid gap-4"
    >
      {failure !== null && <FormError message={failure} />}
      <Field id="new-email" label="Email">
        <Input
          id="new-email"
          type="email"
          value={emailAddress}
          onChange={(event) => setEmailAddress(event.target.value)}
          autoComplete="email"
          required
        />
      </Field>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" size="sm" loading={addEmail.isPending}>
          Send code
        </Button>
      </div>
    </form>
  )
}

function VerifyEmailForm({
  user,
  emailAddressId,
  onBack,
  onVerified,
}: {
  user: UserResource
  emailAddressId: string
  onBack: () => void
  onVerified: () => void
}) {
  const [code, setCode] = useState("")
  const verifyEmail = useVerifyEmailAddress(user)

  const failure = clerkFormErrorMessage(verifyEmail.error)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        verifyEmail.mutate(
          { emailAddressId, code: code.trim() },
          { onSuccess: onVerified }
        )
      }}
      className="grid gap-4"
    >
      {failure !== null && <FormError message={failure} />}
      <Field id="email-code" label="Verification code">
        <Input
          id="email-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          required
        />
      </Field>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" size="sm" loading={verifyEmail.isPending}>
          Verify email
        </Button>
      </div>
    </form>
  )
}
