import type { ComponentProps } from "react"

import { cn } from "@web/lib/utils"

function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- Label is a headless primitive; the consumer associates it with a control via htmlFor or by nesting one. No control can exist at the definition site.
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-tight font-medium select-none",
        className
      )}
      {...props}
    />
  )
}

export { Label }
