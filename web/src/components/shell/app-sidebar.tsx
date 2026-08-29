import { useClerk, useUser } from "@clerk/react"
import { Link, linkOptions } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import { FallbackImage } from "@web/components/shared/fallback-image"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MenuItem,
} from "@web/components/ui/menu"
import { useAvatarImageUrl } from "@web/features/account/queries"
import { CURRENT_PLAN_LABEL } from "@web/features/subscription/plans"
import { Icons } from "@web/lib/icons"

const NAVIGATION_GROUPS = {
  browse: linkOptions([
    { to: HOME_ROUTE, label: "Games", icon: Icons.Gamepad },
    { to: "/best-buys", label: "Best Buys", icon: Icons.Target },
    { to: "/watchlist", label: "Watchlist", icon: Icons.Bookmark },
    { to: "/assistant", label: "Assistant", icon: Icons.Sparkles },
  ]),
  manage: linkOptions([
    { to: "/folders", label: "Folders", icon: Icons.Folder },
    { to: "/deals", label: "Deals", icon: Icons.Briefcase },
    { to: "/ignored", label: "Ignored", icon: Icons.EyeOff },
  ]),
}

type NavigationItem =
  (typeof NAVIGATION_GROUPS)[keyof typeof NAVIGATION_GROUPS][number]

function NavItem({ item }: { item: NavigationItem }) {
  return (
    <Link
      to={item.to}
      activeProps={{ "aria-current": "page" }}
      className="text-muted hover:text-foreground aria-[current=page]:text-foreground focus-visible:ring-ring/50 flex h-7 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium outline-hidden select-none hover:bg-white/8 focus-visible:ring-2 aria-[current=page]:bg-white/8 [&_svg]:size-4 [&_svg]:shrink-0"
    >
      <item.icon aria-hidden />
      {item.label}
    </Link>
  )
}

function AccountMenuAvatar({ userId }: { userId: string }) {
  const avatarUrl = useAvatarImageUrl(userId)

  return (
    <FallbackImage
      sources={[avatarUrl]}
      fallback={<Icons.Account className="size-3.5" aria-hidden />}
      className="size-full object-cover"
    />
  )
}

function AccountMenu() {
  const clerk = useClerk()
  const { user } = useUser()
  const username = user?.username ?? "Account"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-7 max-w-44 items-center gap-1.5 self-start rounded-md px-2.5 text-sm font-medium outline-hidden select-none hover:bg-white/8 aria-expanded:bg-white/8">
        <span className="flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white/8">
          {user ? (
            <AccountMenuAvatar userId={user.id} />
          ) : (
            <Icons.Account className="size-3.5" aria-hidden />
          )}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="-translate-y-px truncate">{username}</span>
          <span className="text-muted translate-y-px text-xs">
            {CURRENT_PLAN_LABEL}
          </span>
        </span>
        <Icons.Selector className="size-3.5 shrink-0" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="start" className="w-48">
        <MenuItem render={<Link to="/account" />}>
          <Icons.Settings aria-hidden />
          Account settings
        </MenuItem>
        <MenuItem render={<Link to="/subscription" />}>
          <Icons.CreditCard aria-hidden />
          Subscription
        </MenuItem>
        <MenuItem variant="destructive" onClick={() => void clerk.signOut()}>
          <Icons.Logout aria-hidden />
          Sign out
        </MenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AppSidebar() {
  const { browse, manage } = NAVIGATION_GROUPS

  return (
    <aside
      aria-label="Primary"
      className="hidden w-56 shrink-0 flex-col gap-3 pt-4 pr-1 pb-3 pl-3 lg:flex"
    >
      <AccountMenu />
      <nav aria-label="Main navigation" className="flex flex-col gap-0.5">
        {browse.map((item) => (
          <NavItem key={item.to} item={item} />
        ))}
        <div aria-hidden className="h-4" />
        {manage.map((item) => (
          <NavItem key={item.to} item={item} />
        ))}
      </nav>
    </aside>
  )
}
