import { cva, type VariantProps } from "class-variance-authority"
import type { ReactNode } from "react"

import { StatBlock } from "@web/components/shared/stat-block"
import { Badge } from "@web/components/ui/badge"
import { Card } from "@web/components/ui/card"
import type { GameDetail } from "@web/features/game-detail/queries"
import { formatCompact } from "@web/lib/format"
import { Icons, type IconComponent } from "@web/lib/icons"

export interface Fact {
  icon: IconComponent
  label: string
  value: string
}

function FactRow({ icon: Icon, label, value }: Fact) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-2.5 text-sm last:border-b-0">
      <span className="text-muted flex items-center gap-1.5 select-none">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </span>
      <span className="tabular text-right font-medium">{value}</span>
    </div>
  )
}

export function InformationCard({ facts }: { facts: readonly Fact[] }) {
  return (
    <Card className="gap-0 py-0">
      <h2 className="px-4 pt-4 text-lg font-semibold select-none">
        Information
      </h2>
      <div className="flex flex-col px-4 py-1.5">
        {facts.map((fact) => (
          <FactRow key={fact.label} {...fact} />
        ))}
      </div>
    </Card>
  )
}

export function BannerBadge({
  icon: Icon,
  children,
}: {
  icon: IconComponent
  children: ReactNode
}) {
  return (
    <Badge
      variant="secondary"
      className="border-transparent bg-black/65 text-white/90 select-none"
    >
      <Icon aria-hidden />
      {children}
    </Badge>
  )
}

const overviewGlowVariants = cva(
  "pointer-events-none absolute -inset-x-2 top-10 -bottom-24 rounded-full blur-2xl",
  {
    variants: {
      glow: {
        purple: "bg-purple-500/15",
        yellow: "bg-yellow-400/15",
        green: "bg-green-500/15",
        red: "bg-red-500/15",
      },
    },
  }
)

interface OverviewStatProps {
  icon: IconComponent
  glow: NonNullable<VariantProps<typeof overviewGlowVariants>["glow"]>
  label: string
  value: string
}

function OverviewStat({ icon, glow, label, value }: OverviewStatProps) {
  return (
    <div className="relative">
      <span aria-hidden className={overviewGlowVariants({ glow })} />
      <StatBlock
        size="lg"
        surface="none"
        align="center"
        className="relative"
        icon={icon}
        label={label}
        value={value}
      />
    </div>
  )
}

export function GameOverviewStats({ game }: { game: GameDetail | null }) {
  return (
    <div className="mx-6 mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <OverviewStat
        icon={Icons.EyeFilled}
        glow="purple"
        label="Visits"
        value={formatCompact(game?.visits)}
      />
      <OverviewStat
        icon={Icons.Star}
        glow="yellow"
        label="Favorites"
        value={formatCompact(game?.favoritedCount)}
      />
      <OverviewStat
        icon={Icons.ThumbUp}
        glow="green"
        label="Likes"
        value={formatCompact(game?.upVotes)}
      />
      <OverviewStat
        icon={Icons.ThumbDown}
        glow="red"
        label="Dislikes"
        value={formatCompact(game?.downVotes)}
      />
    </div>
  )
}
