import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@web/lib/utils"

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "group/switch focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-danger/50 aria-invalid:ring-danger/40 data-checked:bg-primary relative inline-flex shrink-0 items-center rounded-full border border-transparent outline-hidden transition-all after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 aria-invalid:ring-3 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-unchecked:bg-white/8 data-[size=default]:h-4.5 data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="bg-background data-checked:bg-primary-foreground data-unchecked:bg-foreground pointer-events-none block rounded-full ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-checked:translate-x-[calc(100%-2px)] data-unchecked:translate-x-0" />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
