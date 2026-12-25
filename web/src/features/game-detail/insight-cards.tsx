import type { ReactNode } from "react"

import { ToneDot, toneTextClass, type Tone } from "@web/components/shared/tone"
import { Card } from "@web/components/ui/card"
import type { IconComponent } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

export function InsightSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Card className="gap-0 border p-4 shadow-none">
      <h3 className="text-muted mb-2 text-xs font-semibold select-none">
        {title}
      </h3>
      {children}
    </Card>
  )
}

export function BulletList({
  items,
  tone,
}: {
  items: readonly string[]
  tone: Tone
}) {
  return (
    <ul className="space-y-2 text-sm leading-relaxed">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2">
          <ToneDot tone={tone} className="mt-1.5 size-1" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

interface InsightCardProps {
  title: string
  items: readonly string[]
  tone: Tone
  icon: IconComponent
}

export function InsightCard({
  title,
  items,
  tone,
  icon: Icon,
}: InsightCardProps) {
  return (
    <Card className="gap-0 border p-4 shadow-none">
      <div
        className={cn(
          "mb-3 flex items-center gap-2 text-xs font-semibold",
          toneTextClass({ tone })
        )}
      >
        <Icon className="size-4" aria-hidden />
        {title}
      </div>
      {items.length === 0 ? (
        <p className="text-muted text-xs select-none">None listed</p>
      ) : (
        <BulletList items={items} tone={tone} />
      )}
    </Card>
  )
}
