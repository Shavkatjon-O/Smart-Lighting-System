"use client"

import * as React from "react"

import { hexToHsv, hsvToHex, hsvToRgb } from "@/lib/color"
import { cn } from "@/lib/utils"

const RESOLUTION = 480

function paintWheel(canvas: HTMLCanvasElement) {
  canvas.width = RESOLUTION
  canvas.height = RESOLUTION
  const context = canvas.getContext("2d")
  if (!context) return
  const image = context.createImageData(RESOLUTION, RESOLUTION)
  const radius = RESOLUTION / 2
  for (let y = 0; y < RESOLUTION; y += 1) {
    for (let x = 0; x < RESOLUTION; x += 1) {
      const dx = x - radius + 0.5
      const dy = y - radius + 0.5
      const distance = Math.sqrt(dx * dx + dy * dy)
      const offset = (y * RESOLUTION + x) * 4
      const alpha = Math.max(0, Math.min(1, radius - distance))
      if (alpha <= 0) continue
      const hue = (Math.atan2(dy, dx) * 180) / Math.PI
      const rgb = hsvToRgb({ h: hue, s: Math.min(1, distance / radius), v: 1 })
      image.data[offset] = rgb.r
      image.data[offset + 1] = rgb.g
      image.data[offset + 2] = rgb.b
      image.data[offset + 3] = Math.round(alpha * 255)
    }
  }
  context.putImageData(image, 0, 0)
}

export function ColorWheel({
  value,
  onChange,
  onCommit,
  disabled,
  className,
}: {
  value: string
  onChange: (hex: string) => void
  onCommit?: (hex: string) => void
  disabled?: boolean
  className?: string
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const dragging = React.useRef(false)
  const lastHex = React.useRef(value)
  const hsv = hexToHsv(value)
  const angle = (hsv.h * Math.PI) / 180
  const left = 50 + Math.cos(angle) * hsv.s * 50
  const top = 50 + Math.sin(angle) * hsv.s * 50
  const thumb = hsvToHex({ h: hsv.h, s: hsv.s, v: 1 })

  React.useEffect(() => {
    if (canvasRef.current) paintWheel(canvasRef.current)
  }, [])

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const radius = rect.width / 2
    const dx = event.clientX - rect.left - radius
    const dy = event.clientY - rect.top - radius
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
    const saturation = Math.min(1, Math.sqrt(dx * dx + dy * dy) / radius)
    const hex = hsvToHex({ h: hue, s: saturation, v: 1 })
    lastHex.current = hex
    onChange(hex)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 15 : 5
    let { h, s } = hsv
    if (event.key === "ArrowLeft") h -= step
    else if (event.key === "ArrowRight") h += step
    else if (event.key === "ArrowUp") s = Math.min(1, s + step / 100)
    else if (event.key === "ArrowDown") s = Math.max(0, s - step / 100)
    else return
    event.preventDefault()
    const hex = hsvToHex({ h: (h + 360) % 360, s, v: 1 })
    onChange(hex)
    onCommit?.(hex)
  }

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Color wheel"
      aria-valuetext={value}
      aria-valuenow={Math.round(hsv.h)}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-disabled={disabled || undefined}
      onKeyDown={disabled ? undefined : onKeyDown}
      onPointerDown={(event) => {
        if (disabled) return
        event.currentTarget.setPointerCapture(event.pointerId)
        dragging.current = true
        pick(event)
      }}
      onPointerMove={(event) => {
        if (dragging.current) pick(event)
      }}
      onPointerUp={(event) => {
        if (!dragging.current) return
        dragging.current = false
        event.currentTarget.releasePointerCapture(event.pointerId)
        onCommit?.(lastHex.current)
      }}
      onPointerCancel={() => {
        if (!dragging.current) return
        dragging.current = false
        onCommit?.(lastHex.current)
      }}
      className={cn(
        "relative aspect-square w-full touch-none rounded-full select-none",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 size-full rounded-full" />
      <span
        aria-hidden
        className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_1px_6px_rgba(0,0,0,0.45)]"
        style={{ left: `${left}%`, top: `${top}%`, background: thumb }}
      />
    </div>
  )
}
