"use client"

import * as React from "react"
import { Slider as SliderPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  track,
  thumbColor,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & { track?: string; thumbColor?: string }) {
  const values = React.useMemo(
    () => (Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [min]),
    [value, defaultValue, min],
  )

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        "relative flex h-8 w-full touch-none items-center select-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn("relative w-full grow overflow-hidden rounded-full", track ? "h-3" : "h-1.5 bg-surface-3")}
        style={track ? { background: track } : undefined}
      >
        {track ? null : <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full bg-primary" />}
      </SliderPrimitive.Track>
      {values.map((_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          className="block size-6 shrink-0 rounded-full border-2 border-white bg-primary shadow-[0_1px_4px_rgba(0,0,0,0.35)] transition-shadow outline-none disabled:pointer-events-none md:size-5"
          style={thumbColor ? { background: thumbColor } : undefined}
        />
      ))}
    </SliderPrimitive.Root>
  )
}

export { Slider }
