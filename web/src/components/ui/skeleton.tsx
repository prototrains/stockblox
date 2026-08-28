import type { ComponentProps } from "react"

import { cn } from "@web/lib/utils"

function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton rounded-md bg-white/8", className)}
      {...props}
    />
  )
}

export { Skeleton }
