import { Input as InputPrimitive } from "@base-ui/react/input"
import { cva, type VariantProps } from "class-variance-authority"
import type { ReactNode } from "react"

import { cn } from "@web/lib/utils"

const inputVariants = cva(
  "file:text-foreground placeholder:text-muted focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-danger/50 aria-invalid:ring-danger/40 w-full min-w-0 border border-white/15 bg-white/4 outline-hidden transition-colors file:inline-flex file:h-5 file:border-0 file:bg-transparent file:font-medium focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-white/12 disabled:opacity-50 aria-invalid:ring-3",
  {
    variants: {
      size: {
        xs: "h-6 rounded-md px-2 text-xs/4",
        sm: "text-2sm h-7 rounded-md px-2.5",
        md: "h-8 rounded-lg px-2.5 text-sm/5",
        lg: "h-9 rounded-lg px-2.5 text-sm/5",
      },
      withIcon: {
        true: "",
        false: "",
      },
      withEnd: {
        true: "",
        false: "",
      },
    },
    compoundVariants: [
      { size: "xs", withIcon: true, className: "pl-6" },
      { size: "sm", withIcon: true, className: "pl-7" },
      { size: "md", withIcon: true, className: "pl-8" },
      { size: "lg", withIcon: true, className: "pl-9" },
      { size: "xs", withEnd: true, className: "pr-6" },
      { size: "sm", withEnd: true, className: "pr-7" },
      { size: "md", withEnd: true, className: "pr-8" },
      { size: "lg", withEnd: true, className: "pr-9" },
    ],
    defaultVariants: {
      size: "sm",
      withIcon: false,
      withEnd: false,
    },
  }
)

const inputIconSlotVariants = cva(
  "text-muted pointer-events-none absolute top-1/2 flex -translate-y-1/2 items-center",
  {
    variants: {
      size: {
        xs: "left-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "left-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        md: "left-2.5 [&_svg:not([class*='size-'])]:size-4",
        lg: "left-2.5 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  }
)

const inputEndSlotVariants = cva(
  "absolute top-1/2 flex -translate-y-1/2 items-center",
  {
    variants: {
      size: {
        xs: "right-1",
        sm: "right-1",
        md: "right-1.5",
        lg: "right-1.5",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  }
)

type InputSize = NonNullable<VariantProps<typeof inputVariants>["size"]>

interface InputProps extends Omit<InputPrimitive.Props, "size"> {
  size?: InputSize
  icon?: ReactNode
  right?: ReactNode
  wrapperClassName?: string
}

function Input({
  className,
  wrapperClassName,
  size = "sm",
  icon,
  right,
  ...props
}: InputProps) {
  const control = (
    <InputPrimitive
      data-slot="input"
      className={cn(
        inputVariants({
          size,
          withIcon: icon != null,
          withEnd: right != null,
        }),
        className
      )}
      {...props}
    />
  )

  if (icon == null && right == null) return control

  return (
    <div className={cn("relative", wrapperClassName)}>
      {icon != null && (
        <span className={inputIconSlotVariants({ size })}>{icon}</span>
      )}
      {control}
      {right != null && (
        <span className={inputEndSlotVariants({ size })}>{right}</span>
      )}
    </div>
  )
}

export { Input, type InputSize }
