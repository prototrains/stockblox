import { createFileRoute } from "@tanstack/react-router"

import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { SubscriptionPanel } from "@web/features/subscription/subscription-panel"

export const Route = createFileRoute("/_authed/subscription")({
  component: SubscriptionPage,
})

function SubscriptionPage() {
  return (
    <PageShell width="content">
      <PageHeader
        title="Subscription"
        description="Pricing and Stripe checkout are still being finalized. Hold tight."
      />
      <SubscriptionPanel />
    </PageShell>
  )
}
