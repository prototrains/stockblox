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
import { useUpdateUsername } from "@web/features/account/queries"
import { clerkFormErrorMessage } from "@web/features/auth/clerk-errors"

interface EditUsernameDialogProps {
  user: UserResource
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function EditUsernameDialog({
  user,
  open,
  onOpenChange,
}: EditUsernameDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit username</DialogTitle>
          <DialogDescription>
            Your username identifies you across StockBlox.
          </DialogDescription>
        </DialogHeader>
        <EditUsernameForm user={user} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function EditUsernameForm({
  user,
  onSaved,
}: {
  user: UserResource
  onSaved: () => void
}) {
  const currentUsername = user.username ?? ""
  const [username, setUsername] = useState(currentUsername)
  const updateUsername = useUpdateUsername(user)

  const dirty = username.trim() !== currentUsername
  const failure = clerkFormErrorMessage(updateUsername.error)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        updateUsername.mutate(username.trim(), {
          onSuccess: () => {
            toast.success("Username updated")
            onSaved()
          },
        })
      }}
      className="grid gap-4"
    >
      {failure !== null && <FormError message={failure} />}
      <Field id="edit-username" label="Username">
        <Input
          id="edit-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
        />
      </Field>
      <Button
        type="submit"
        size="sm"
        disabled={!dirty}
        loading={updateUsername.isPending}
      >
        Save changes
      </Button>
    </form>
  )
}
