import { IconLoader } from "@tabler/icons-react"
import type { ComponentProps } from "react"

import { cn } from "@web/lib/utils"

function Spinner({ className, ...props }: ComponentProps<typeof IconLoader>) {
  return (
    <IconLoader
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
