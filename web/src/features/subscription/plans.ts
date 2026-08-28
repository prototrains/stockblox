import type { Tone } from "@web/components/shared/tone"
import { Icons, type IconComponent } from "@web/lib/icons"

type PlanStatus = "current" | "recommended" | "available"

export interface PlanTier {
  id: string
  label: string
  pitch: string
  price: string
  cadence: string
  icon: IconComponent
  tone: Tone
  perks: readonly string[]
  status: PlanStatus
}

const FREE_TIER = {
  id: "free",
  label: "Free",
  pitch: "Get a feel for the index without commitment.",
  price: "$0",
  cadence: "forever",
  icon: Icons.Bolt,
  tone: "neutral",
  perks: [
    "Browse the indexed catalogue",
    "Up to 25 game analyses per day",
    "Single watchlist",
  ],
  status: "current",
} satisfies PlanTier

export const CURRENT_PLAN_LABEL = FREE_TIER.label

export const PLAN_TIERS = [
  FREE_TIER,
  {
    id: "pro",
    label: "Pro",
    pitch: "For solo scouts working several targets at once.",
    price: "TBD",
    cadence: "per month",
    icon: Icons.Rocket,
    tone: "info",
    perks: [
      "Unlimited analyses and revenue estimates",
      "Best Buys tiers + saved filters",
      "Deal rooms with password sharing",
      "CSV export of any filtered list",
    ],
    status: "recommended",
  },
  {
    id: "studio",
    label: "Studio",
    pitch: "For teams sourcing and closing across many targets.",
    price: "TBD",
    cadence: "per seat / month",
    icon: Icons.Trophy,
    tone: "warning",
    perks: [
      "Everything in Pro",
      "Shared folders and team watchlists",
      "Priority data refresh",
      "Direct support channel",
    ],
    status: "available",
  },
] satisfies PlanTier[]

export const PLAN_BADGES = {
  current: { label: "Current", tone: "success" },
  recommended: { label: "Most likely default", tone: "info" },
} satisfies Record<
  Exclude<PlanStatus, "available">,
  { label: string; tone: Tone }
>
