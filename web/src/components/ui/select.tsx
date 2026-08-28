import { Select as SelectPrimitive } from "@base-ui/react/select"
import { IconCheck, IconSelector } from "@tabler/icons-react"
import { cva, type VariantProps } from "class-variance-authority"

import { popupItemVariants } from "@web/components/ui/menu"
import { cn } from "@web/lib/utils"

const selectTriggerVariants = cva(
  "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-danger/50 aria-invalid:ring-danger/40 data-placeholder:text-muted flex w-fit items-center justify-between border border-white/15 bg-white/4 whitespace-nowrap outline-hidden transition-colors select-none hover:bg-white/8 focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      size: {
        xs: "h-6 gap-1 rounded-md pr-1.5 pl-2 text-xs/4 [&_svg:not([class*='size-'])]:size-3",
        sm: "text-2sm h-7 gap-1 rounded-md pr-1.5 pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-8 gap-1.5 rounded-lg pr-2 pl-2.5 text-sm/5 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-9 gap-1.5 rounded-lg pr-2 pl-2.5 text-sm/5 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  }
)

type SelectTriggerSize = NonNullable<
  VariantProps<typeof selectTriggerVariants>["size"]
>

function Select({
  modal = false,
  ...props
}: SelectPrimitive.Root.Props<string>) {
  return <SelectPrimitive.Root modal={modal} {...props} />
}

function SelectLabel({ className, ...props }: SelectPrimitive.Label.Props) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("text-sm leading-none font-medium select-none", className)}
      {...props}
    />
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn(
        "flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-left",
        className
      )}
      {...props}
    />
  )
}

function SelectTrigger({
  className,
  size,
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: SelectTriggerSize
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(selectTriggerVariants({ size }), className)}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon
        render={
          <IconSelector
            className="text-muted pointer-events-none"
            aria-hidden="true"
          />
        }
      />
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset = 0,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={false}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            "popup-transition bg-surface relative min-w-(--anchor-width) origin-(--transform-origin) overflow-hidden rounded-lg border shadow-md",
            className
          )}
          {...props}
        >
          <SelectPrimitive.List className="relative max-h-(--available-height) overflow-x-hidden overflow-y-auto p-1">
            {children}
          </SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        popupItemVariants({ indicator: "trailing" }),
        "w-full",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 shrink-0 items-center gap-2 whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
        }
      >
        <IconCheck className="pointer-events-none" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

export {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
}
