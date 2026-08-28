import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { cn } from "@web/lib/utils"

const cardVariants = cva(
  "bg-surface flex flex-col overflow-hidden rounded-xl border text-sm",
  {
    variants: {
      size: {
        default: "gap-4 py-4",
        sm: "gap-3 py-3",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

function Card({
  className,
  size,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof cardVariants>) {
  return (
    <div
      data-slot="card"
      className={cn(cardVariants({ size }), className)}
      {...props}
    />
  )
}

export { Card }
