import {
  AlarmClockIcon,
  HouseIcon,
  MonitorIcon,
  PaletteIcon,
  SettingsIcon,
  WebhookIcon,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: HouseIcon },
  { href: "/looks/", label: "Looks", icon: PaletteIcon },
  { href: "/sync/", label: "Screen sync", icon: MonitorIcon },
  { href: "/schedules/", label: "Schedules", icon: AlarmClockIcon },
  { href: "/automations/", label: "Automations", icon: WebhookIcon },
  { href: "/settings/", label: "Settings", icon: SettingsIcon },
]

export function normalizePath(path: string): string {
  return path.endsWith("/") ? path : `${path}/`
}

export function isActive(item: NavItem, pathname: string): boolean {
  const path = normalizePath(pathname)
  if (item.href === "/") return path === "/" || path.startsWith("/light/")
  return path.startsWith(item.href)
}
