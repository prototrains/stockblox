import type { ReactNode } from "react"

import { cn } from "@web/lib/utils"

interface PageHeaderProps {
  title: string
  description: string
  children?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  description,
  children,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-3",
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight select-none">
          {title}
        </h1>
        <p className="text-muted mt-1 text-sm select-none">{description}</p>
      </div>
      {children}
    </div>
  )
}
