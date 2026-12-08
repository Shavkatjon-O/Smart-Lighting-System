"use client"

import { WifiOffIcon } from "lucide-react"

import { useLights } from "@/lib/store"

export function LiveBanner() {
  const { live } = useLights()
  if (live !== "closed") return null
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+var(--safe-bottom))] z-40 flex justify-center px-4 md:bottom-5 md:pl-60"
    >
      <span className="flex items-center gap-2 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-[12px] text-text-2 shadow-lg">
        <WifiOffIcon className="size-3.5" aria-hidden />
        Live updates paused, reconnecting
      </span>
    </div>
  )
}
