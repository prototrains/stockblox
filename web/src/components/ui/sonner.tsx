import {
  IconAlertOctagon,
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
} from "@tabler/icons-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

import { Spinner } from "@web/components/ui/spinner"
import type { CssVarStyle } from "@web/lib/utils"

function Toaster({ ...props }: ToasterProps) {
  const toasterStyle: CssVarStyle = {
    "--normal-bg": "var(--color-surface)",
    "--normal-text": "var(--color-foreground)",
    "--normal-border": "var(--color-border)",
    "--border-radius": "var(--radius-lg)",
  }

  return (
    <Sonner
      theme="dark"
      icons={{
        success: <IconCircleCheck className="size-4" aria-hidden="true" />,
        info: <IconInfoCircle className="size-4" aria-hidden="true" />,
        warning: <IconAlertTriangle className="size-4" aria-hidden="true" />,
        error: <IconAlertOctagon className="size-4" aria-hidden="true" />,
        loading: <Spinner className="size-4" />,
      }}
      style={toasterStyle}
      {...props}
    />
  )
}

export { Toaster }
