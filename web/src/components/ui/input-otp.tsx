import { OTPField as OTPFieldPrimitive } from "@base-ui/react/otp-field"
import type { ComponentProps } from "react"

import { cn } from "@web/lib/utils"

function InputOTP({
  className,
  ...props
}: ComponentProps<typeof OTPFieldPrimitive.Root>) {
  return (
    <OTPFieldPrimitive.Root
      data-slot="input-otp"
      className={cn(
        "has-aria-invalid:border-danger has-aria-invalid:ring-danger/40 flex items-center rounded-lg has-disabled:opacity-50 has-aria-invalid:ring-3",
        className
      )}
      {...props}
    />
  )
}

function InputOTPSlot({
  className,
  ...props
}: ComponentProps<typeof OTPFieldPrimitive.Input>) {
  return (
    <OTPFieldPrimitive.Input
      data-slot="input-otp-slot"
      spellCheck={false}
      className={cn(
        "aria-invalid:border-danger focus:border-ring focus:ring-ring/50 focus:aria-invalid:border-danger focus:aria-invalid:ring-danger/40 size-8 border-y border-r border-white/15 bg-white/4 text-center text-sm/5 outline-hidden transition-all first:rounded-l-lg first:border-l last:rounded-r-lg focus:z-10 focus:ring-3 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  )
}

export { InputOTP, InputOTPSlot }
