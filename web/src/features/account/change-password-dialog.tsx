import type { UserResource } from "@clerk/react/types"
import { useState } from "react"
import { toast } from "sonner"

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
import { useUpdatePassword } from "@web/features/account/queries"
import { clerkFormErrorMessage } from "@web/features/auth/clerk-errors"

interface ChangePasswordDialogProps {
  user: UserResource
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ChangePasswordDialog({
  user,
  open,
  onOpenChange,
}: ChangePasswordDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>
            Choose a strong password you do not use elsewhere.
          </DialogDescription>
        </DialogHeader>
        <ChangePasswordForm user={user} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ChangePasswordForm({
  user,
  onSaved,
}: {
  user: UserResource
  onSaved: () => void
}) {
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const updatePassword = useUpdatePassword(user)

  const failure = clerkFormErrorMessage(updatePassword.error)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        updatePassword.mutate(
          { currentPassword, newPassword },
          {
            onSuccess: () => {
              toast.success("Password updated")
              onSaved()
            },
          }
        )
      }}
      className="grid gap-4"
    >
      {failure !== null && <FormError message={failure} />}
      {user.passwordEnabled && (
        <Field id="current-password" label="Current password">
          <Input
            id="current-password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>
      )}
      <Field id="new-password" label="New password">
        <Input
          id="new-password"
          type="password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          autoComplete="new-password"
          required
        />
      </Field>
      <Button
        type="submit"
        size="sm"
        disabled={newPassword.length === 0}
        loading={updatePassword.isPending}
      >
        Update password
      </Button>
    </form>
  )
}
