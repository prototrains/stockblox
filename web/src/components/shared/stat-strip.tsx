import { ToneDot } from "@web/components/shared/tone"
import { cn } from "@web/lib/utils"

interface StatStripItem {
  label: string
  value: string
  live?: boolean
}

interface StatStripProps {
  items: readonly StatStripItem[]
  className?: string
}

export function StatStrip({ items, className }: StatStripProps) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {items.map((item) => (
        <div
          key={item.label}
          className="bg-surface flex items-center gap-2 rounded-lg border px-3 py-1.5 select-none"
        >
          {item.live === true && <ToneDot tone="success" />}
          <span className="tabular text-sm font-semibold">{item.value}</span>
          <span className="text-muted text-xs">{item.label}</span>
        </div>
      ))}
    </div>
  )
}
