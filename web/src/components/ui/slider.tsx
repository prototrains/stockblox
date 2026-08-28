import { Slider as SliderPrimitive } from "@base-ui/react/slider"

import { cn } from "@web/lib/utils"

interface SliderProps extends SliderPrimitive.Root.Props {
  thumbLabels: readonly string[]
}

function Slider({
  className,
  thumbLabels,
  min = 0,
  max = 100,
  ...props
}: SliderProps) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn(
        "data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full",
        className
      )}
      min={min}
      max={max}
      thumbAlignment="edge"
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-none items-center py-1 select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col">
        <SliderPrimitive.Track className="relative grow overflow-hidden rounded-full bg-white/8 select-none data-[orientation=horizontal]:h-2 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-2">
          <SliderPrimitive.Indicator className="bg-primary select-none data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full" />
        </SliderPrimitive.Track>
        {thumbLabels.map((thumbLabel, index) => (
          <SliderPrimitive.Thumb
            key={thumbLabel}
            index={index}
            aria-label={thumbLabel}
            className="bg-foreground ring-primary/30 relative block h-5 w-1.5 shrink-0 rounded-full shadow-sm transition-[box-shadow] select-none after:absolute after:-inset-x-2.5 after:-inset-y-1 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
