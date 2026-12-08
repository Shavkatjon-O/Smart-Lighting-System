"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { BrandMark } from "@/components/shell/brand"
import { LiveBanner } from "@/components/shell/live-banner"
import { NAV_ITEMS, isActive } from "@/components/shell/navigation"
import { cn } from "@/lib/utils"

function Sidebar({ pathname }: { pathname: string }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-hairline bg-surface md:flex">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <BrandMark />
        <span className="text-[15px] font-semibold text-foreground">Smart Lighting</span>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-0.5 px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item, pathname)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] transition-colors",
                active ? "bg-surface-2 font-medium text-foreground" : "text-text-2 hover:bg-surface-2 hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}

function TabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-surface/90 pb-safe backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-6 px-safe">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item, pathname)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap transition-colors max-[400px]:text-[10px] max-[360px]:tracking-tight",
                active ? "font-medium text-foreground" : "text-text-3",
              )}
            >
              <Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
              {item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/"
  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-surface px-3 py-2 text-[13px] text-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <Sidebar pathname={pathname} />
      <div className="md:pl-60">
        <LiveBanner />
        <div id="content" tabIndex={-1} className="pb-[calc(5rem+var(--safe-bottom))] outline-none md:pb-10">
          {children}
        </div>
      </div>
      <TabBar pathname={pathname} />
    </div>
  )
}
