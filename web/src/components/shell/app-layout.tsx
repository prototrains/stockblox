import { Outlet } from "@tanstack/react-router"

import { AppBottomNav } from "@web/components/shell/app-bottom-nav"
import { AppSidebar } from "@web/components/shell/app-sidebar"

export function AppLayout() {
  return (
    <div className="bg-sidebar flex h-svh w-full overflow-hidden">
      <a
        href="#main-content"
        className="bg-background ring-ring sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:ring-2"
      >
        Skip to main content
      </a>
      <AppSidebar />
      <div className="bg-background relative m-1.5 mb-[calc(4.25rem_+_env(safe-area-inset-bottom))] flex min-w-0 flex-1 flex-col rounded-xl border shadow-sm sm:m-2 lg:mb-2">
        <main
          id="main-content"
          className="min-h-0 flex-1 overflow-y-auto rounded-xl"
        >
          <Outlet />
        </main>
      </div>
      <AppBottomNav />
    </div>
  )
}
