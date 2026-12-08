"use client"

import { PowerIcon, PowerOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { kelvinToHex } from "@/lib/color"
import { actGroup } from "@/lib/store"

const QUICK = [
  { name: "Red", hex: "#ff2a1a" },
  { name: "Amber", hex: "#ffb000" },
  { name: "Green", hex: "#00d26a" },
  { name: "Blue", hex: "#1f4dff" },
  { name: "Violet", hex: "#7a2cff" },
]

export function GroupBar({ disabled }: { disabled?: boolean }) {
  return (
    <section aria-label="All lights" className="flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-foreground">All lights</h2>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => void actGroup([], { kind: "power", on: false })}
          >
            <PowerOffIcon />
            All off
          </Button>
          <Button size="sm" disabled={disabled} onClick={() => void actGroup([], { kind: "power", on: true })}>
            <PowerIcon />
            All on
          </Button>
        </div>
      </div>
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4">
        <button
          type="button"
          disabled={disabled}
          onClick={() => void actGroup([], { kind: "white", kelvin: 2700 })}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-input bg-surface pr-3.5 pl-1.5 text-[14px] text-foreground transition-colors hover:bg-surface-2 disabled:opacity-40 md:h-9 md:text-[13px]"
        >
          <span
            aria-hidden
            className="size-7 rounded-full border border-black/10 md:size-6 dark:border-white/15"
            style={{ background: kelvinToHex(2700) }}
          />
          Warm white
        </button>
        {QUICK.map((color) => (
          <button
            key={color.hex}
            type="button"
            aria-label={`All lights ${color.name.toLowerCase()}`}
            disabled={disabled}
            onClick={() => void actGroup([], { kind: "color", color: color.hex })}
            className="size-10 shrink-0 rounded-full border border-black/10 transition-transform active:scale-95 disabled:opacity-40 md:size-9 dark:border-white/15"
            style={{ background: color.hex }}
          />
        ))}
      </div>
    </section>
  )
}
