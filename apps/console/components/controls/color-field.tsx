"use client"

import * as React from "react"

import { ColorWheel } from "@/components/controls/color-wheel"
import { HexInput } from "@/components/controls/hex-input"
import { Swatches } from "@/components/controls/swatches"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

export function ColorPicker({
  value,
  onChange,
  onCommit,
}: {
  value: string
  onChange: (hex: string) => void
  onCommit?: (hex: string) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="mx-auto w-full max-w-[220px]">
        <ColorWheel value={value} onChange={onChange} onCommit={onCommit} />
      </div>
      <Swatches
        size="small"
        value={value}
        onPick={(hex) => {
          onChange(hex)
          onCommit?.(hex)
        }}
      />
      <HexInput
        value={value}
        onCommit={(hex) => {
          onChange(hex)
          onCommit?.(hex)
        }}
      />
    </div>
  )
}

export function ColorField({
  value,
  onChange,
  label,
  className,
  showHex = true,
}: {
  value: string
  onChange: (hex: string) => void
  label: string
  className?: string
  showHex?: boolean
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}, ${value}`}
          className={cn(
            "inline-flex h-10 items-center gap-2.5 rounded-lg border border-input bg-surface pr-3 pl-1.5 text-[14px] text-foreground transition-colors hover:border-hairline-strong md:h-9 md:text-[13px]",
            !showHex && "w-10 justify-center px-0 md:w-9",
            className,
          )}
        >
          <span
            aria-hidden
            className="size-7 shrink-0 rounded-md border border-black/10 md:size-6 dark:border-white/15"
            style={{ background: value }}
          />
          {showHex ? <span className="font-data uppercase">{value}</span> : null}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px]">
        <ColorPicker value={value} onChange={onChange} />
      </PopoverContent>
    </Popover>
  )
}
