import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { Input, type InputSize } from "@web/components/ui/input"
import { cn } from "@web/lib/utils"

const inputGroupVariants = cva(
  "has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 has-[[data-slot][aria-invalid=true]]:border-danger has-[[data-slot][aria-invalid=true]]:ring-danger/40 relative flex w-full min-w-0 items-center border border-white/15 bg-white/4 outline-hidden transition-colors has-disabled:bg-white/12 has-disabled:opacity-50 has-[[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot][aria-invalid=true]]:ring-3",
  {
    variants: {
      size: {
        xs: "h-6 rounded-md has-[>[data-align=inline-end]]:[&>input]:pr-1.5 has-[>[data-align=inline-start]]:[&>input]:pl-1.5",
        sm: "h-7 rounded-md has-[>[data-align=inline-end]]:[&>input]:pr-1.5 has-[>[data-align=inline-start]]:[&>input]:pl-1.5",
        md: "h-8 rounded-lg has-[>[data-align=inline-end]]:[&>input]:pr-2 has-[>[data-align=inline-start]]:[&>input]:pl-2",
        lg: "h-9 rounded-lg has-[>[data-align=inline-end]]:[&>input]:pr-2 has-[>[data-align=inline-start]]:[&>input]:pl-2",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  }
)

const inputGroupAddonVariants = cva(
  "text-muted flex h-auto min-w-0 cursor-text items-center justify-center gap-1 py-1 font-medium select-none",
  {
    variants: {
      align: {
        "inline-start": "order-first has-[>button]:-ml-1",
        "inline-end": "order-last has-[>button]:-mr-1",
      },
      size: {
        xs: "text-xs/4 [&>svg:not([class*='size-'])]:size-3",
        sm: "text-2sm [&>svg:not([class*='size-'])]:size-3.5",
        md: "text-sm/5 [&>svg:not([class*='size-'])]:size-4",
        lg: "text-sm/5 [&>svg:not([class*='size-'])]:size-4",
      },
    },
    compoundVariants: [
      { align: "inline-start", size: "xs", className: "pl-2" },
      { align: "inline-start", size: "sm", className: "pl-2.5" },
      { align: "inline-start", size: "md", className: "pl-2.5" },
      { align: "inline-start", size: "lg", className: "pl-2.5" },
      { align: "inline-end", size: "xs", className: "pr-2" },
      { align: "inline-end", size: "sm", className: "pr-2.5" },
      { align: "inline-end", size: "md", className: "pr-2.5" },
      { align: "inline-end", size: "lg", className: "pr-2.5" },
    ],
    defaultVariants: {
      align: "inline-start",
      size: "sm",
    },
  }
)

function InputGroup({
  className,
  size,
  ...props
}: ComponentProps<"div"> & { size?: InputSize }) {
  return (
    <div
      data-slot="input-group"
      className={cn(inputGroupVariants({ size }), className)}
      {...props}
    />
  )
}

function InputGroupAddon({
  className,
  align = "inline-start",
  size,
  ...props
}: ComponentProps<"div"> &
  VariantProps<typeof inputGroupAddonVariants> & { size?: InputSize }) {
  return (
    <div
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align, size }), className)}
      {...props}
    />
  )
}

function InputGroupInput({
  className,
  ...props
}: ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="input-group-control"
      className={cn(
        "h-full flex-1 rounded-none border-0 bg-transparent ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0",
        className
      )}
      {...props}
    />
  )
}

export { InputGroup, InputGroupAddon, InputGroupInput }
