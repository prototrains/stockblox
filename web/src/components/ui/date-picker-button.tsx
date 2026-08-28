import { useState, type ComponentProps, type ReactNode } from "react"

import { Button } from "@web/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@web/components/ui/popover"
import { cn } from "@web/lib/utils"

interface DatePickerButtonProps {
  label: string
  icon: ReactNode
  ariaLabel: string
  align?: ComponentProps<typeof PopoverContent>["align"]
  variant?: ComponentProps<typeof Button>["variant"]
  size?: ComponentProps<typeof Button>["size"]
  disabled?: boolean
  muted?: boolean
  className?: string
  children: (closePicker: () => void) => ReactNode
}

function DatePickerButton({
  label,
  icon,
  ariaLabel,
  align = "start",
  variant = "outline",
  size = "sm",
  disabled = false,
  muted = false,
  className,
  children,
}: DatePickerButtonProps) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant={variant}
            size={size}
            disabled={disabled}
            aria-label={ariaLabel}
            className={className}
          />
        }
      >
        {icon}
        <span className={cn("truncate", muted && "text-muted")}>{label}</span>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-0">
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  )
}

export { DatePickerButton }
