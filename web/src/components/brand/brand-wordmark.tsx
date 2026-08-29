import { cn } from "@web/lib/utils"

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="h-full w-auto" aria-hidden="true">
        <rect
          x="3"
          y="20"
          width="6"
          height="9"
          rx="1.5"
          fill="currentColor"
          opacity="0.4"
        />
        <rect
          x="13"
          y="13"
          width="6"
          height="16"
          rx="1.5"
          fill="currentColor"
          opacity="0.7"
        />
        <rect x="23" y="4" width="6" height="25" rx="1.5" fill="currentColor" />
      </svg>
      <span className="text-xl leading-none font-semibold tracking-tight">
        Stock<span className="text-primary">Blox</span>
      </span>
    </div>
  )
}
