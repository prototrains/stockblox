import { useRouterState } from "@tanstack/react-router"

import { cn } from "@web/lib/utils"

export function RouteProgress() {
  const isNavigating = useRouterState({
    select: (state) => state.status === "pending",
  })

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden transition-opacity duration-200",
        isNavigating ? "opacity-100" : "opacity-0"
      )}
    >
      <div className="bg-primary route-progress-bar h-full w-1/3 rounded-r-full" />
    </div>
  )
}
