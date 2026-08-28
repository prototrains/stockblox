import { useState, type ComponentProps } from "react"

import { Input } from "@web/components/ui/input"
import { Icons } from "@web/lib/icons"

interface PasswordInputProps extends Omit<
  ComponentProps<typeof Input>,
  "type" | "right"
> {
  autoComplete: "current-password" | "new-password" | "off"
  defaultRevealed?: boolean
}

function PasswordInput({
  autoComplete,
  defaultRevealed = false,
  ...props
}: PasswordInputProps) {
  const [revealed, setRevealed] = useState(defaultRevealed)
  const RevealIcon = revealed ? Icons.EyeOff : Icons.Eye

  return (
    <Input
      type={revealed ? "text" : "password"}
      autoComplete={autoComplete}
      right={
        <button
          type="button"
          aria-label={revealed ? "Hide password" : "Show password"}
          onClick={() => setRevealed((current) => !current)}
          className="text-muted hover:text-foreground focus-visible:ring-ring/50 flex size-5 items-center justify-center rounded-md outline-hidden transition-colors focus-visible:ring-3"
        >
          <RevealIcon className="size-3.5" aria-hidden />
        </button>
      }
      {...props}
    />
  )
}

export { PasswordInput }
