import { useState, type FormEvent } from "react"
import { toast } from "sonner"

import { Button, ButtonLink } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Input } from "@web/components/ui/input"
import {
  PLAN_BADGES,
  PLAN_TIERS,
  type PlanTier,
} from "@web/features/subscription/plans"
import { StatusPill, toneTextClass } from "@web/components/shared/tone"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

function PlanTierCard({ tier }: { tier: PlanTier }) {
  const TierIcon = tier.icon
  const badge = tier.status === "available" ? null : PLAN_BADGES[tier.status]
  const recommended = tier.status === "recommended"

  return (
    <Card
      className={cn(
        "relative flex flex-col gap-4 p-5",
        recommended && "border-white/30 bg-white/3"
      )}
    >
      {badge !== null && (
        <StatusPill
          tone={badge.tone}
          label={badge.label}
          className="absolute top-3 right-3"
        />
      )}
      <div className="flex items-center gap-2">
        <TierIcon
          className={cn("size-5 shrink-0", toneTextClass({ tone: tier.tone }))}
          aria-hidden
        />
        <p className="text-lg font-semibold tracking-tight">{tier.label}</p>
      </div>
      <p className="text-muted text-sm">{tier.pitch}</p>
      <div className="flex items-baseline gap-1.5">
        <span className="text-3xl font-semibold tracking-tight">
          {tier.price}
        </span>
        <span className="text-muted text-xs">{tier.cadence}</span>
      </div>
      <ul className="grid gap-1.5 text-sm">
        {tier.perks.map((perk) => (
          <li key={perk} className="flex items-start gap-2">
            <Icons.Check
              className="text-success-bright mt-0.5 size-4 shrink-0"
              aria-hidden
            />
            <span className="text-muted">{perk}</span>
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        variant={recommended ? "default" : "outline"}
        disabled
        className="mt-auto w-full"
        icon={<Icons.Rocket aria-hidden />}
      >
        {tier.status === "current" ? "Current plan" : "Stripe checkout (soon)"}
      </Button>
    </Card>
  )
}

function PromoCodeForm() {
  const [promoCode, setPromoCode] = useState("")

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (promoCode.trim().length === 0) return
    setPromoCode("")
    toast.error(
      "Promo codes aren't wired up yet. Join the Discord to request one."
    )
  }

  return (
    <Card className="gap-3 p-5">
      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-center gap-2"
      >
        <Input
          value={promoCode}
          onChange={(event) => setPromoCode(event.target.value)}
          placeholder="ACQ-XXXXXX-XXXXXX"
          autoComplete="off"
          spellCheck={false}
          icon={<Icons.Key aria-hidden />}
          wrapperClassName="min-w-0 flex-1"
          className="font-mono tracking-wider uppercase"
        />
        <Button
          type="submit"
          size="sm"
          disabled={promoCode.trim().length === 0}
          icon={<Icons.Bolt aria-hidden />}
        >
          Redeem
        </Button>
      </form>
      <p className="text-muted text-xs">
        Got a code from Discord or an early access drop? Enter it above to
        unlock the matching plan.
      </p>
    </Card>
  )
}

export function SubscriptionPanel() {
  return (
    <>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {PLAN_TIERS.map((tier) => (
          <PlanTierCard key={tier.id} tier={tier} />
        ))}
      </div>

      <div className="mt-8">
        <p className="mb-3 text-sm font-semibold">Redeem a code</p>
        <PromoCodeForm />
      </div>

      <Card className="mt-4 gap-2 p-5">
        <p className="text-sm font-semibold">Want in early?</p>
        <p className="text-muted text-sm">
          Plans and pricing aren't locked yet. Until Stripe is wired in, join
          the Discord and an admin will hand-issue a promo code after payment.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <ButtonLink
            size="sm"
            icon={<Icons.Discord aria-hidden />}
            render={
              <a
                href="https://discord.gg"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open StockBlox Discord"
              />
            }
          >
            Open Discord
          </ButtonLink>
        </div>
      </Card>
    </>
  )
}
