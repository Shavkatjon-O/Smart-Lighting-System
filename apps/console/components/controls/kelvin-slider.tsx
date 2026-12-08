"use client"

import { LiveSlider } from "@/components/controls/level-slider"
import { cssGradient, kelvinToHex } from "@/lib/color"
import { formatKelvin } from "@/lib/format"

export function kelvinTrack(min: number, max: number): string {
  const steps = 6
  const colors = Array.from({ length: steps + 1 }, (_, index) => kelvinToHex(min + ((max - min) * index) / steps))
  return cssGradient(colors)
}

export function KelvinSlider({
  value,
  min,
  max,
  onSend,
  disabled,
}: {
  value: number
  min: number
  max: number
  onSend: (kelvin: number) => void
  disabled?: boolean
}) {
  const clamped = Math.max(min, Math.min(max, value))
  return (
    <LiveSlider
      label="Color temperature"
      min={min}
      max={max}
      step={50}
      value={clamped}
      onSend={onSend}
      disabled={disabled}
      track={kelvinTrack(min, max)}
      thumbColor={kelvinToHex(clamped)}
      format={formatKelvin}
    />
  )
}
