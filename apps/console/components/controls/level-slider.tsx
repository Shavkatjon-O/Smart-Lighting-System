"use client"

import * as React from "react"
import { SunDimIcon, SunIcon } from "lucide-react"

import { Slider } from "@/components/ui/slider"
import { useThrottle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

export function LiveSlider({
  value,
  min,
  max,
  step = 1,
  onSend,
  label,
  disabled,
  track,
  thumbColor,
  format,
  className,
}: {
  value: number
  min: number
  max: number
  step?: number
  onSend: (value: number) => void
  label: string
  disabled?: boolean
  track?: string
  thumbColor?: string
  format?: (value: number) => string
  className?: string
}) {
  const throttle = useThrottle(150)
  const [draft, setDraft] = React.useState<number | null>(null)
  const shown = draft ?? value
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[shown]}
        disabled={disabled}
        track={track}
        thumbColor={thumbColor}
        onValueChange={([next]) => {
          setDraft(next)
          throttle.run(() => onSend(next))
        }}
        onValueCommit={([next]) => {
          throttle.flush(() => onSend(next))
          setDraft(null)
        }}
      />
      {format ? (
        <span className="w-16 shrink-0 text-right font-data text-[13px] text-text-2">{format(shown)}</span>
      ) : null}
    </div>
  )
}

export function BrightnessSlider({
  value,
  onSend,
  disabled,
  className,
  compact = false,
}: {
  value: number
  onSend: (value: number) => void
  disabled?: boolean
  className?: string
  compact?: boolean
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {compact ? null : <SunDimIcon aria-hidden className="size-4 shrink-0 text-text-3" />}
      <LiveSlider
        label="Brightness"
        min={1}
        max={100}
        value={Math.max(1, Math.min(100, value || 1))}
        onSend={onSend}
        disabled={disabled}
        format={(level) => `${level}%`}
        className="min-w-0 flex-1"
      />
      {compact ? null : <SunIcon aria-hidden className="hidden size-4 shrink-0 text-text-3 sm:block" />}
    </div>
  )
}
