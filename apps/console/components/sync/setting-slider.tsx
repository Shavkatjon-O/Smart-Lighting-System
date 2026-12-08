"use client"

import * as React from "react"

import { Slider } from "@/components/ui/slider"

export function SettingSlider({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  hint?: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  onChange: (value: number) => void
}) {
  const id = React.useId()
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label id={id} className="text-[13px] font-medium text-text-2">
          {label}
        </label>
        <span className="font-data text-[13px] text-foreground">{format(value)}</span>
      </div>
      <Slider aria-labelledby={id} min={min} max={max} step={step} value={[value]} onValueChange={([next]) => onChange(next)} />
      {hint ? <p className="text-[12px] text-text-3">{hint}</p> : null}
    </div>
  )
}
