import type { ReactNode } from "react"

import { Label } from "@web/components/ui/label"
import { Icons } from "@web/lib/icons"

interface FieldProps {
  id: string
  label: string
  error?: string | undefined
  labelAction?: ReactNode
  children: ReactNode
}

function Field({ id, label, error, labelAction, children }: FieldProps) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      {children}
      {error !== undefined && <p className="text-danger text-xs">{error}</p>}
    </div>
  )
}

function FormError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="border-danger/40 bg-danger/10 text-danger flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"
    >
      <Icons.Alert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  )
}

export { Field, FormError }
