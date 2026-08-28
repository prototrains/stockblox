import { cva, type VariantProps } from "class-variance-authority"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@web/lib/utils"

const segmentedControlVariants = cva(
  "relative isolate flex items-center gap-0.5",
  {
    variants: {
      size: {
        xs: "rounded-lg border p-0.5",
        md: "",
      },
    },
    defaultVariants: {
      size: "xs",
    },
  }
)

const segmentedIndicatorVariants = cva(
  "pointer-events-none absolute -z-10 bg-white/8 transition-[left,top,width,height] ease-out",
  {
    variants: {
      size: {
        xs: "rounded-md",
        md: "rounded-lg",
      },
    },
    defaultVariants: {
      size: "xs",
    },
  }
)

const segmentedItemVariants = cva(
  "focus-visible:ring-ring/50 not-data-active:text-muted data-active:text-foreground not-data-active:hover:text-foreground flex items-center font-medium outline-hidden transition-colors select-none focus-visible:ring-3",
  {
    variants: {
      size: {
        xs: "min-h-6 gap-1 rounded-md px-2 py-1 text-xs/4 [&_svg:not([class*='size-'])]:size-3",
        md: "min-h-8 gap-1.5 rounded-lg px-2.5 py-1.5 text-sm/5 not-data-active:hover:bg-white/4 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      size: "xs",
    },
  }
)

type SegmentedSize = NonNullable<
  VariantProps<typeof segmentedControlVariants>["size"]
>

interface IndicatorRect {
  left: number
  top: number
  width: number
  height: number
}

interface SegmentedOption<Value extends string> {
  value: Value
  label: string
  icon?: ReactNode
  ariaLabel?: string
}

interface SegmentedControlProps<Value extends string> {
  options: readonly SegmentedOption<Value>[]
  value: Value
  onValueChange: (value: Value) => void
  ariaLabel: string
  size?: SegmentedSize
  className?: string
}

function isSameRect(current: IndicatorRect | null, next: IndicatorRect) {
  return (
    current !== null &&
    current.left === next.left &&
    current.top === next.top &&
    current.width === next.width &&
    current.height === next.height
  )
}

function SegmentedControl<Value extends string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  size = "xs",
  className,
}: SegmentedControlProps<Value>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [indicator, setIndicator] = useState<IndicatorRect | null>(null)
  const activeIndex = options.findIndex((option) => option.value === value)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (container === null) return undefined
    const measure = () => {
      const active = container.querySelectorAll("button")[activeIndex]
      if (active === undefined) {
        setIndicator(null)
        return
      }
      const next: IndicatorRect = {
        left: active.offsetLeft,
        top: active.offsetTop,
        width: active.offsetWidth,
        height: active.offsetHeight,
      }
      setIndicator((current) => (isSameRect(current, next) ? current : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [activeIndex])

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      className={cn(segmentedControlVariants({ size }), className)}
    >
      {indicator !== null && (
        <span
          aria-hidden
          className={segmentedIndicatorVariants({ size })}
          style={indicator}
        />
      )}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.ariaLabel}
          data-active={option.value === value || undefined}
          onClick={() => onValueChange(option.value)}
          className={segmentedItemVariants({ size })}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  )
}

export { SegmentedControl }
