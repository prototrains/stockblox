import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import type { ReactNode } from "react"

import { Spinner } from "@web/components/ui/spinner"
import { cn } from "@web/lib/utils"

const buttonVariants = cva(
  "focus-visible:before:border-ring focus-visible:ring-ring/50 aria-invalid:before:border-danger/50 aria-invalid:ring-danger/40 relative isolate inline-flex shrink-0 items-center justify-center border border-transparent font-medium whitespace-nowrap outline-hidden transition-all select-none before:absolute before:-inset-px before:-z-10 before:rounded-[inherit] before:border before:border-transparent before:bg-clip-padding before:transition-all before:will-change-transform focus-visible:ring-3 active:brightness-90 active:before:scale-[.97] disabled:opacity-50 aria-invalid:ring-3 data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "text-primary-foreground before:bg-primary hover:before:bg-primary/90 before:bg-[radial-gradient(130%_110%_at_50%_8%,oklch(0.84_0.16_215/0.38),transparent_70%)]",
        outline:
          "hover:text-foreground aria-expanded:text-foreground before:border-white/15 before:bg-white/4 hover:before:bg-white/8 aria-expanded:before:bg-white/8",
        secondary:
          "text-foreground before:bg-white/8 hover:before:bg-white/6 aria-expanded:before:bg-white/8",
        ghost:
          "hover:text-foreground aria-expanded:text-foreground hover:before:bg-white/8 active:before:bg-white/15 aria-expanded:before:bg-white/15",
        destructive:
          "text-danger before:bg-danger/20 hover:before:bg-danger/30 focus-visible:ring-danger/40 focus-visible:before:border-danger/40",
        link: "text-link underline-offset-4 hover:underline",
        dim: "text-muted hover:text-foreground aria-expanded:text-foreground",
      },
      size: {
        xs: "h-6 gap-1 rounded-md px-2 text-xs/4 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "text-2sm h-7 gap-1 rounded-md px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-8 gap-1.5 rounded-lg px-2.5 text-sm/5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-9 gap-1.5 rounded-lg px-2.5 text-sm/5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-4",
      },
      iconOnly: {
        true: "aspect-square px-0",
        false: "",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
      iconOnly: false,
    },
  }
)

const SPINNER_SIZE_CLASS = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
  lg: "size-4",
} satisfies Record<ButtonSize, string>

type ButtonVariants = VariantProps<typeof buttonVariants>
type ButtonSize = NonNullable<ButtonVariants["size"]>

interface ButtonSurfaceProps {
  variant?: NonNullable<ButtonVariants["variant"]>
  size?: ButtonSize
  iconOnly?: boolean
  icon?: ReactNode
  iconEnd?: ReactNode
}

function iconLayout(
  icon: ReactNode,
  iconEnd: ReactNode,
  children: ReactNode
): ReactNode {
  return (
    <>
      {icon != null && (
        <span data-icon="inline-start" className="contents">
          {icon}
        </span>
      )}
      {children}
      {iconEnd != null && (
        <span data-icon="inline-end" className="contents">
          {iconEnd}
        </span>
      )}
    </>
  )
}

interface ButtonProps extends ButtonPrimitive.Props, ButtonSurfaceProps {
  loading?: boolean
}

function Button({
  className,
  variant = "default",
  size = "md",
  iconOnly = false,
  loading = false,
  icon,
  iconEnd,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const spinner = (
    <Spinner aria-hidden="true" className={SPINNER_SIZE_CLASS[size]} />
  )

  let content: ReactNode = children
  if (loading && iconOnly) {
    content = spinner
  } else if (icon != null || iconEnd != null) {
    content = iconLayout(
      loading && icon != null ? spinner : icon,
      loading && icon == null ? spinner : iconEnd,
      children
    )
  } else if (loading) {
    content = (
      <>
        <span className="invisible">{children}</span>
        <span className="absolute inset-0 flex items-center justify-center">
          {spinner}
        </span>
      </>
    )
  }

  return (
    <ButtonPrimitive
      data-slot="button"
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      focusableWhenDisabled
      className={cn(buttonVariants({ variant, size, iconOnly }), className)}
      {...props}
    >
      {content}
    </ButtonPrimitive>
  )
}

interface ButtonLinkProps extends ButtonSurfaceProps {
  className?: string
  children?: ReactNode
  render: useRender.RenderProp
}

function ButtonLink({
  className,
  variant = "default",
  size = "md",
  iconOnly = false,
  icon,
  iconEnd,
  children,
  render,
}: ButtonLinkProps) {
  return useRender({
    render,
    defaultTagName: "a",
    props: {
      "data-slot": "button-link",
      className: cn(buttonVariants({ variant, size, iconOnly }), className),
      children: iconLayout(icon, iconEnd, children),
    },
  })
}

export { Button, ButtonLink, buttonVariants }
