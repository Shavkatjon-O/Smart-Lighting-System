"use client"

import { CheckIcon } from "lucide-react"

import { readableOn } from "@/lib/color"
import { cn } from "@/lib/utils"

export const QUICK_COLORS = [
  { name: "Red", hex: "#ff2a1a" },
  { name: "Orange", hex: "#ff7a00" },
  { name: "Amber", hex: "#ffb000" },
  { name: "Yellow", hex: "#ffe14d" },
  { name: "Lime", hex: "#8cff3a" },
  { name: "Green", hex: "#00d26a" },
  { name: "Teal", hex: "#00d9c0" },
  { name: "Sky", hex: "#2fb8ff" },
  { name: "Blue", hex: "#1f4dff" },
  { name: "Violet", hex: "#7a2cff" },
  { name: "Magenta", hex: "#ff2bd6" },
  { name: "Pink", hex: "#ff6fa5" },
  { name: "White", hex: "#ffffff" },
]

export function Swatches({
  value,
  onPick,
  colors = QUICK_COLORS,
  className,
  size = "default",
}: {
  value?: string | null
  onPick: (hex: string) => void
  colors?: { name: string; hex: string }[]
  className?: string
  size?: "default" | "small"
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {colors.map((color) => {
        const active = value?.toLowerCase() === color.hex
        return (
          <button
            key={color.hex}
            type="button"
            aria-label={color.name}
            aria-pressed={active}
            onClick={() => onPick(color.hex)}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full border border-black/10 transition-transform active:scale-95 dark:border-white/15",
              size === "small" ? "size-8" : "size-10 md:size-9",
              active && "ring-2 ring-foreground ring-offset-2 ring-offset-surface",
            )}
            style={{ background: color.hex }}
          >
            {active ? <CheckIcon className="size-4" style={{ color: readableOn(color.hex) }} /> : null}
          </button>
        )
      })}
    </div>
  )
}
