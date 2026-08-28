import { Link } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { ButtonLink } from "@web/components/ui/button"
import { Skeleton } from "@web/components/ui/skeleton"
import { Icons } from "@web/lib/icons"

export function GameDetailSkeleton() {
  return (
    <output className="block">
      <span className="sr-only">Loading game...</span>
      <div className="px-6 pt-6">
        <Skeleton className="h-4 w-40" />
      </div>
      <PageShell className="pt-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <Skeleton className="h-80 w-full rounded-xl" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }, (_unused, index) => (
                <Skeleton key={index} className="h-20 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-80 w-full rounded-xl" />
          </div>
          <Skeleton className="h-96 w-full rounded-xl lg:w-104 lg:shrink-0" />
        </div>
      </PageShell>
    </output>
  )
}

export function NotIndexedView() {
  return (
    <StateView
      icon={Icons.Search}
      headingLevel={1}
      title="Game not indexed"
      description="We have not indexed this game yet, or the universe id is invalid."
      action={
        <ButtonLink
          size="sm"
          icon={<Icons.ArrowLeft aria-hidden />}
          render={<Link to={HOME_ROUTE} />}
        >
          Back to games
        </ButtonLink>
      }
    />
  )
}
