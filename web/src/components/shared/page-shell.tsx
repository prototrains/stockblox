import { cva, type VariantProps } from "class-variance-authority"
import type { ReactNode } from "react"

import { cn } from "@web/lib/utils"

const pageShellVariants = cva("mx-auto w-full px-4 py-4 sm:px-6 sm:py-6", {
  variants: {
    width: {
      wide: "max-w-375",
      content: "max-w-6xl",
      narrow: "max-w-4xl",
      form: "max-w-3xl",
      compact: "max-w-xl",
      dialog: "max-w-md",
    },
  },
  defaultVariants: {
    width: "wide",
  },
})

interface PageShellProps extends VariantProps<typeof pageShellVariants> {
  children: ReactNode
  className?: string
}

export function PageShell({ width, children, className }: PageShellProps) {
  return (
    <div className={cn(pageShellVariants({ width }), className)}>
      {children}
    </div>
  )
}
