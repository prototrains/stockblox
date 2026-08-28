import type { UserResource } from "@clerk/react/types"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { AccountAvatar } from "@web/features/account/account-avatar"
import { ChangePasswordDialog } from "@web/features/account/change-password-dialog"
import { EditUsernameDialog } from "@web/features/account/edit-username-dialog"
import { ManageEmailsDialog } from "@web/features/account/manage-emails-dialog"
import { useSignOut } from "@web/features/account/queries"
import { clerkErrorMessage } from "@web/features/auth/clerk-errors"
import { Icons } from "@web/lib/icons"

type AccountDialog = "username" | "emails" | "password"

const MEMBER_SINCE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
})

export function AccountPanel({ user }: { user: UserResource }) {
  const [openDialog, setOpenDialog] = useState<AccountDialog | null>(null)
  const signOut = useSignOut()

  const primaryEmail = user.primaryEmailAddress?.emailAddress
  const additionalEmails = user.emailAddresses.length - 1
  const memberSince =
    user.createdAt === null ? null : MEMBER_SINCE_FORMAT.format(user.createdAt)

  function handleOpenChange(open: boolean) {
    if (!open) setOpenDialog(null)
  }

  return (
    <>
      <Card className="gap-0 py-0">
        <div className="flex items-center gap-4 border-b p-5">
          <AccountAvatar userId={user.id} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <p className="truncate text-lg font-semibold">
                {user.username ?? "Your account"}
              </p>
              <Button
                variant="link"
                size="sm"
                iconOnly
                aria-label="Edit username"
                onClick={() => setOpenDialog("username")}
                className="text-muted hover:text-foreground"
              >
                <Icons.Edit className="size-5" aria-hidden />
              </Button>
            </div>
            {memberSince !== null && (
              <p className="text-muted text-xs select-none">
                Member since {memberSince}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">Email addresses</p>
            <p className="text-muted truncate text-sm">
              {primaryEmail ?? "No primary email"}
              {additionalEmails > 0 && (
                <span className="text-muted/60">
                  {" "}
                  · +{additionalEmails} more
                </span>
              )}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpenDialog("emails")}
          >
            Manage
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 border-t px-5 py-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpenDialog("password")}
            icon={<Icons.Lock aria-hidden />}
          >
            Change password
          </Button>
          <Button
            variant="destructive"
            size="sm"
            loading={signOut.isPending}
            onClick={() =>
              signOut.mutate(undefined, {
                onError: (error) => toast.error(clerkErrorMessage(error)),
              })
            }
            icon={<Icons.Logout aria-hidden />}
          >
            Sign out
          </Button>
        </div>
      </Card>

      <EditUsernameDialog
        user={user}
        open={openDialog === "username"}
        onOpenChange={handleOpenChange}
      />
      <ManageEmailsDialog
        user={user}
        open={openDialog === "emails"}
        onOpenChange={handleOpenChange}
      />
      <ChangePasswordDialog
        user={user}
        open={openDialog === "password"}
        onOpenChange={handleOpenChange}
      />
    </>
  )
}
