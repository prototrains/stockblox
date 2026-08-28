import type { ComponentProps } from "react"

import { cn } from "@web/lib/utils"

function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "placeholder:text-muted focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-danger/50 aria-invalid:ring-danger/40 text-2sm flex field-sizing-content min-h-16 w-full rounded-md border border-white/15 bg-white/4 px-2.5 py-1.5 outline-hidden transition-colors focus-visible:ring-3 disabled:cursor-not-allowed disabled:bg-white/12 disabled:opacity-50 aria-invalid:ring-3",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
