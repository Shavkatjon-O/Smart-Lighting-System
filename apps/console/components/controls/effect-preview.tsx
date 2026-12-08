"use client"

import * as React from "react"

import { previewFrame, renderFrame } from "@/lib/effects"
import { useReducedMotion } from "@/lib/hooks"
import type { EffectInfo } from "@/lib/types"
import { cn } from "@/lib/utils"

function paint(canvas: HTMLCanvasElement, colors: string[]) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext("2d")
  if (!context) return
  context.clearRect(0, 0, width, height)
  const gap = Math.max(1, Math.round(1.5 * ratio))
  const count = colors.length
  const cell = (width - gap * (count - 1)) / count
  for (let index = 0; index < count; index += 1) {
    context.fillStyle = colors[index]
    const x = index * (cell + gap)
    context.fillRect(Math.round(x), 0, Math.max(1, Math.round(cell)), height)
  }
}

export function EffectPreview({
  effect,
  params,
  segments = 15,
  className,
  started,
}: {
  effect: EffectInfo
  params: Record<string, unknown>
  segments?: number
  className?: string
  started?: number
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const reduced = useReducedMotion()
  const count = Math.max(1, Math.min(30, segments || 15))

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (reduced) {
      const still = effect.finite ? previewFrame(effect, 4, count, params) : renderFrame(effect.name, 2.5, count, params)
      paint(canvas, still)
      return
    }
    let frame = 0
    let visible = true
    let last = 0
    const start = performance.now()
    const tick = (now: number) => {
      frame = 0
      if (!visible) return
      if (now - last >= 40) {
        last = now
        const colors =
          started !== undefined
            ? renderFrame(effect.name, Math.max(0, Date.now() / 1000 - started), count, params)
            : previewFrame(effect, (now - start) / 1000, count, params)
        paint(canvas, colors)
      }
      frame = window.requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting)
      if (visible && frame === 0) frame = window.requestAnimationFrame(tick)
    })
    observer.observe(canvas)
    frame = window.requestAnimationFrame(tick)
    return () => {
      observer.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [effect, params, count, reduced, started])

  return <canvas ref={canvasRef} aria-hidden className={cn("block h-3 w-full overflow-hidden rounded-full", className)} />
}
