import type { ReactNode } from "react"

import { Button } from "@web/components/ui/button"
import { apiErrorMessage } from "@web/lib/api/errors"
import { Icons, type IconComponent } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

interface StateViewProps {
  icon: IconComponent
  title: string
  description: string
  tone?: "default" | "danger"
  headingLevel?: 1 | 2 | undefined
  action?: ReactNode
  className?: string
}

export function StateView({
  icon: Icon,
  title,
  description,
  tone = "default",
  headingLevel = 2,
  action,
  className,
}: StateViewProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2"
  return (
    <div
      className={cn(
        "flex min-h-100 w-full flex-1 flex-col items-center justify-center px-6 py-12 text-center",
        className
      )}
    >
      <span
        className={cn(
          "mb-4 flex size-12 items-center justify-center rounded-2xl",
          tone === "danger"
            ? "bg-danger/15 text-danger"
            : "text-foreground bg-white/8"
        )}
      >
        <Icon className="size-6" aria-hidden />
      </span>
      <Heading className="text-lg font-semibold select-none">{title}</Heading>
      <p className="text-muted mt-1.5 max-w-md text-sm text-balance select-none">
        {description}
      </p>
      {action !== undefined && <div className="mt-5">{action}</div>}
    </div>
  )
}

interface ErrorStateProps {
  error: unknown
  onRetry: () => void
  headingLevel?: 1 | 2
}

export function ErrorState({ error, onRetry, headingLevel }: ErrorStateProps) {
  return (
    <StateView
      icon={Icons.Alert}
      tone="danger"
      headingLevel={headingLevel}
      title="Could not load"
      description={apiErrorMessage(error)}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <Icons.Refresh aria-hidden />
          Try again
        </Button>
      }
    />
  )
}

interface NoticeBannerProps {
  icon?: IconComponent
  children: ReactNode
  action?: ReactNode
}

export function NoticeBanner({
  icon: Icon = Icons.Alert,
  children,
  action,
}: NoticeBannerProps) {
  return (
    <div
      aria-live="polite"
      className="border-warning/30 bg-warning/10 text-warning-bright mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-xs"
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="select-none">{children}</span>
      {action}
    </div>
  )
}

export function StaleBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <NoticeBanner
      action={
        <Button
          variant="ghost"
          size="xs"
          className="hover:bg-warning/15 hover:text-warning-bright ml-auto h-5"
          onClick={onRetry}
        >
          Retry
        </Button>
      }
    >
      Could not refresh; showing the last loaded data.
    </NoticeBanner>
  )
}
