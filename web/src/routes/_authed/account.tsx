import { createFileRoute } from "@tanstack/react-router"

import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { AccountPanel } from "@web/features/account/account-panel"

export const Route = createFileRoute("/_authed/account")({
  component: AccountPage,
})

function AccountPage() {
  const user = Route.useRouteContext({ select: (context) => context.user })

  return (
    <PageShell width="compact">
      <PageHeader
        title="Account"
        description="Manage your profile, email addresses, and password."
      />
      <div className="mt-6">
        <AccountPanel user={user} />
      </div>
    </PageShell>
  )
}
