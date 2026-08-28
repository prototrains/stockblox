import { Link } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import { StateView } from "@web/components/shared/state-view"
import { ButtonLink } from "@web/components/ui/button"
import { Icons } from "@web/lib/icons"

export function NotFoundPage() {
  return (
    <div className="bg-background flex min-h-svh w-full flex-col items-center justify-center">
      <StateView
        icon={Icons.Alert}
        headingLevel={1}
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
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
    </div>
  )
}
