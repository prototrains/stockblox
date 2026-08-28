import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"

import { cn } from "@web/lib/utils"

function Separator({ className, ...props }: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      className={cn(
        "border-border shrink-0 data-[orientation=horizontal]:h-0 data-[orientation=horizontal]:w-full data-[orientation=horizontal]:border-t data-[orientation=vertical]:h-full data-[orientation=vertical]:w-0 data-[orientation=vertical]:self-stretch data-[orientation=vertical]:border-l",
        className
      )}
      {...props}
    />
  )
}

export { Separator }
