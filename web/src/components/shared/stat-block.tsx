import { cva, type VariantProps } from "class-variance-authority"
import type { ReactNode } from "react"

import type { IconComponent } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

type StatSize = "xs" | "sm" | "md" | "lg"

const statBlockVariants = cva("", {
  variants: {
    surface: {
      none: "",
      muted: "rounded-md bg-white/3 px-2 py-1.5",
    },
    align: {
      start: "",
      center: "flex flex-col items-center gap-0.5 text-center",
    },
  },
  defaultVariants: {
    surface: "none",
    align: "start",
  },
})

const statLabelVariants = cva(
  "text-muted flex items-center gap-1 select-none",
  {
    variants: {
      size: {
        xs: "text-2xs font-medium",
        sm: "text-xs font-semibold",
        md: "text-xs font-semibold",
        lg: "text-sm font-semibold",
      } satisfies Record<StatSize, string>,
    },
  }
)

const statValueVariants = cva("tabular", {
  variants: {
    size: {
      xs: "text-sm font-semibold",
      sm: "text-sm font-semibold",
      md: "text-base font-bold",
      lg: "text-2xl font-bold tracking-tight",
    } satisfies Record<StatSize, string>,
  },
})

interface StatBlockProps extends VariantProps<typeof statBlockVariants> {
  label: string
  labelEnd?: ReactNode
  value: string
  detail?: string
  icon?: IconComponent
  size?: StatSize
  className?: string
}

export function StatBlock({
  label,
  labelEnd,
  value,
  detail,
  icon: Icon,
  size = "sm",
  surface,
  align,
  className,
}: StatBlockProps) {
  return (
    <div className={cn(statBlockVariants({ surface, align }), className)}>
      <p className={statLabelVariants({ size })}>
        {Icon !== undefined && <Icon className="size-3" aria-hidden />}
        {label}
        {labelEnd}
      </p>
      <p className={statValueVariants({ size })}>{value}</p>
      {detail !== undefined && (
        <p className="text-muted mt-1 text-xs">{detail}</p>
      )}
    </div>
  )
}
