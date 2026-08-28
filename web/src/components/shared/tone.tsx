import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@web/lib/utils"

export type Tone =
  | "success"
  | "warning"
  | "info"
  | "danger"
  | "prospect"
  | "neutral"

export const toneTextClass = cva("", {
  variants: {
    tone: {
      success: "text-success-bright",
      warning: "text-warning-bright",
      info: "text-info-bright",
      danger: "text-danger-bright",
      prospect: "text-prospect-bright",
      neutral: "text-muted",
    } satisfies Record<Tone, string>,
  },
})

export const toneFillClass = cva("", {
  variants: {
    tone: {
      success: "bg-success-bright",
      warning: "bg-warning-bright",
      info: "bg-info-bright",
      danger: "bg-danger-bright",
      prospect: "bg-prospect-bright",
      neutral: "bg-muted",
    } satisfies Record<Tone, string>,
  },
})

export const tonePillClass = cva("", {
  variants: {
    tone: {
      success: "bg-success/15 text-success-bright",
      warning: "bg-warning/15 text-warning-bright",
      info: "bg-info/15 text-info-bright",
      danger: "bg-danger/15 text-danger-bright",
      prospect: "bg-prospect/15 text-prospect-bright",
      neutral: "text-muted bg-white/3",
    } satisfies Record<Tone, string>,
  },
})

interface ToneDotProps {
  tone: Tone
  className?: string
}

export function ToneDot({ tone, className }: ToneDotProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        toneFillClass({ tone }),
        className
      )}
    />
  )
}

const statusPillVariants = cva(
  "inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium select-none",
  {
    variants: {
      size: {
        xs: "text-2xs px-2 py-0.5",
        sm: "px-2 py-0.5 text-xs",
        md: "px-2 py-1 text-xs",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  }
)

interface StatusPillProps extends VariantProps<typeof statusPillVariants> {
  tone: Tone
  label: string
  title?: string | undefined
  className?: string
}

export function StatusPill({
  tone,
  label,
  title,
  size = "sm",
  className,
}: StatusPillProps) {
  return (
    <span
      title={title}
      className={cn(
        statusPillVariants({ size }),
        tonePillClass({ tone }),
        className
      )}
    >
      <ToneDot tone={tone} />
      {label}
    </span>
  )
}
