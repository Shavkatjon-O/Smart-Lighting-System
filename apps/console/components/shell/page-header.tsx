"use client"

import * as React from "react"
import Link from "next/link"
import { ChevronLeftIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export function PageHeader({
  title,
  subtitle,
  back,
  actions,
  accent,
}: {
  title: string
  subtitle?: React.ReactNode
  back?: { href: string; label: string }
  actions?: React.ReactNode
  accent?: string | null
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-background/90 pt-safe backdrop-blur-md">
      <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center gap-3 px-4 py-2.5 md:px-8">
        {back ? (
          <Link
            href={back.href}
            aria-label={back.label}
            className="-ml-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-text-2 transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            <ChevronLeftIcon className="size-5" />
          </Link>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2.5">
            {accent !== undefined ? (
              <span
                aria-hidden
                className={cn("size-3.5 shrink-0 rounded-full", accent ? "" : "border border-hairline-strong")}
                style={accent ? { background: accent } : undefined}
              />
            ) : null}
            <h1 className="truncate text-[20px] font-semibold tracking-tight text-foreground md:text-[22px]">{title}</h1>
          </div>
          {subtitle ? <div className="truncate text-[13px] text-text-3">{subtitle}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
    </header>
  )
}

export function PageBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <main className={cn("mx-auto w-full max-w-5xl px-4 pt-4 md:px-8 md:pt-6", className)}>{children}</main>
}
