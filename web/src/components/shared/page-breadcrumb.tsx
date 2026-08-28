import { Link, type LinkProps } from "@tanstack/react-router"
import type { ReactNode } from "react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@web/components/ui/breadcrumb"
import { Icons } from "@web/lib/icons"

type BackTarget = NonNullable<LinkProps["to"]>

interface BackLinkProps {
  to: BackTarget
  label: string
}

export function BackLink({ to, label }: BackLinkProps) {
  return (
    <Link
      to={to}
      className="text-muted hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded-sm text-sm outline-hidden transition-colors select-none focus-visible:ring-3"
    >
      <Icons.ArrowLeft className="size-4" aria-hidden />
      {label}
    </Link>
  )
}

interface PageBreadcrumbProps {
  to: BackTarget
  parentLabel: string
  current: string
  trailing?: ReactNode
}

export function PageBreadcrumb({
  to,
  parentLabel,
  current,
  trailing,
}: PageBreadcrumbProps) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Breadcrumb className="min-w-0 flex-1 select-none">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink
              className="focus-visible:ring-ring/50 flex items-center gap-1 rounded-sm outline-hidden focus-visible:ring-3"
              render={<Link to={to} />}
            >
              <Icons.ArrowLeft className="size-4" aria-hidden />
              {parentLabel}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="max-w-[40ch] truncate">
              {current}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {trailing}
    </div>
  )
}
