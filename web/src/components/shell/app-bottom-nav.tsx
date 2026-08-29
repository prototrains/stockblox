import { useClerk } from "@clerk/react"
import { Link, linkOptions } from "@tanstack/react-router"

import { HOME_ROUTE } from "@web/app/home-route"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MenuItem,
} from "@web/components/ui/menu"
import { Icons } from "@web/lib/icons"

const PRIMARY_ITEMS = linkOptions([
  { to: HOME_ROUTE, label: "Games", icon: Icons.Gamepad },
  { to: "/best-buys", label: "Best Buys", icon: Icons.Target },
  { to: "/assistant", label: "Assistant", icon: Icons.Sparkles },
  { to: "/deals", label: "Deals", icon: Icons.Briefcase },
])

type PrimaryItem = (typeof PRIMARY_ITEMS)[number]

const TAB_CLASS =
  "text-muted aria-[current=page]:text-foreground focus-visible:ring-ring/50 flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md py-1.5 text-2xs font-medium outline-hidden select-none focus-visible:ring-2 [&_svg]:size-5 [&_svg]:shrink-0"

function BottomTab({ item }: { item: PrimaryItem }) {
  return (
    <Link
      to={item.to}
      activeProps={{ "aria-current": "page" }}
      className={TAB_CLASS}
    >
      <item.icon aria-hidden />
      <span className="max-w-full truncate">{item.label}</span>
    </Link>
  )
}

export function AppBottomNav() {
  const clerk = useClerk()

  return (
    <nav
      aria-label="Main navigation"
      className="bg-sidebar fixed inset-x-0 bottom-0 z-40 flex items-stretch gap-0.5 border-t px-1.5 pt-1.5 pb-[calc(0.375rem_+_env(safe-area-inset-bottom))] lg:hidden"
    >
      {PRIMARY_ITEMS.map((item) => (
        <BottomTab key={item.to} item={item} />
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger className={TAB_CLASS}>
          <Icons.Dots aria-hidden />
          <span className="max-w-full truncate">More</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-52">
          <MenuItem render={<Link to="/watchlist" />}>
            <Icons.Bookmark aria-hidden />
            Watchlist
          </MenuItem>
          <MenuItem render={<Link to="/folders" />}>
            <Icons.Folder aria-hidden />
            Folders
          </MenuItem>
          <MenuItem render={<Link to="/ignored" />}>
            <Icons.EyeOff aria-hidden />
            Ignored
          </MenuItem>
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
    </nav>
  )
}
