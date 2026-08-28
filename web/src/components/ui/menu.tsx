import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { IconCheck, IconChevronRight } from "@tabler/icons-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@web/lib/utils"

const popupItemVariants = cva(
  "relative flex min-h-8 items-center gap-1.5 rounded-md py-1.5 text-sm/5 outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "data-highlighted:text-foreground data-highlighted:**:text-foreground data-highlighted:bg-white/8",
        destructive: "text-danger data-highlighted:bg-danger/20",
      },
      indicator: {
        none: "px-2",
        trailing: "pr-7 pl-2",
      },
    },
    defaultVariants: {
      variant: "default",
      indicator: "none",
    },
  }
)

const DropdownMenu = MenuPrimitive.Root
const DropdownMenuTrigger = MenuPrimitive.Trigger
const ContextMenu = ContextMenuPrimitive.Root
const MenuSub = MenuPrimitive.SubmenuRoot

type MenuContentProps = MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >

function ContextMenuTrigger({
  className,
  ...props
}: ContextMenuPrimitive.Trigger.Props) {
  return (
    <ContextMenuPrimitive.Trigger
      className={cn("select-none", className)}
      {...props}
    />
  )
}

function MenuContent({
  align,
  alignOffset,
  side,
  sideOffset,
  className,
  ...props
}: MenuContentProps) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="isolate z-50 outline-hidden"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          data-slot="menu-content"
          className={cn(
            "popup-transition bg-surface max-h-(--available-height) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg border p-1 shadow-md outline-hidden data-closed:overflow-hidden",
            className
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  className,
  ...props
}: MenuContentProps) {
  return (
    <MenuContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className={cn("w-(--anchor-width)", className)}
      {...props}
    />
  )
}

function ContextMenuContent({
  align = "start",
  alignOffset = 4,
  side = "right",
  sideOffset = 0,
  ...props
}: MenuContentProps) {
  return (
    <MenuContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      {...props}
    />
  )
}

function MenuSubContent({ className, ...props }: MenuContentProps) {
  return (
    <MenuContent
      align="start"
      alignOffset={-3}
      side="right"
      sideOffset={0}
      className={cn("min-w-24 shadow-lg", className)}
      {...props}
    />
  )
}

type MenuItemVariant = NonNullable<
  VariantProps<typeof popupItemVariants>["variant"]
>

function MenuItem({
  className,
  variant,
  ...props
}: MenuPrimitive.Item.Props & { variant?: MenuItemVariant }) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-item"
      className={cn(popupItemVariants({ variant }), className)}
      {...props}
    />
  )
}

function MenuSubTrigger({
  className,
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="menu-sub-trigger"
      className={cn(
        popupItemVariants(),
        "data-popup-open:text-foreground data-popup-open:bg-white/8",
        className
      )}
      {...props}
    >
      {children}
      <IconChevronRight className="ml-auto" aria-hidden="true" />
    </MenuPrimitive.SubmenuTrigger>
  )
}

function MenuCheckboxItem({
  className,
  children,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="menu-checkbox-item"
      className={cn(popupItemVariants({ indicator: "trailing" }), className)}
      {...props}
    >
      <span className="pointer-events-none absolute right-2 flex items-center justify-center">
        <MenuPrimitive.CheckboxItemIndicator>
          <IconCheck aria-hidden="true" />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  )
}

function MenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="menu-separator"
      className={cn("border-border -mx-1 my-1 h-0 border-t", className)}
      {...props}
    />
  )
}

export {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  popupItemVariants,
}
