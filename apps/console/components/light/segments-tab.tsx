"use client"

import * as React from "react"
import {
  ArrowLeftRightIcon,
  BlendIcon,
  DownloadIcon,
  PaintBucketIcon,
  RainbowIcon,
  RotateCwIcon,
  SendIcon,
} from "lucide-react"

import { ColorField } from "@/components/controls/color-field"
import { Strip } from "@/components/controls/strip"
import { Swatches } from "@/components/controls/swatches"
import { EmptyState, Panel } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { gradientBetween, rainbow, resample } from "@/lib/color"
import { act } from "@/lib/store"
import type { Light } from "@/lib/types"
import { cn } from "@/lib/utils"

function cellsFromState(light: Light): string[] {
  const count = light.segments
  if (count <= 0) return []
  if (light.state.segments && light.state.segments.length > 0) return resample(light.state.segments, count)
  return Array.from({ length: count }, () => light.state.color ?? "#ffffff")
}

export function SegmentsTab({ light, onOpenSettings }: { light: Light; onOpenSettings: () => void }) {
  const count = light.segments
  const [cells, setCells] = React.useState<string[]>(() => cellsFromState(light))
  const [brush, setBrush] = React.useState("#ff7a00")
  const [from, setFrom] = React.useState("#ff3c00")
  const [to, setTo] = React.useState("#2f6bff")
  const [busy, setBusy] = React.useState(false)
  const painting = React.useRef(false)

  if (count <= 0) {
    return (
      <Panel>
        <EmptyState icon={<BlendIcon />} title="Segments are off for this light">
          <span>Set how many segments the strip has to paint each one its own color.</span>
          <Button variant="outline" onClick={onOpenSettings}>
            Set the segment count
          </Button>
        </EmptyState>
      </Panel>
    )
  }

  const paintAt = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - rect.left) / rect.width) * count)
    if (index < 0 || index >= count) return
    setCells((previous) => {
      if (previous[index] === brush) return previous
      const next = [...previous]
      next[index] = brush
      return next
    })
  }

  const apply = async () => {
    setBusy(true)
    await act(light.id, { kind: "segments", colors: cells })
    setBusy(false)
  }

  const current = light.state.mode === "segments" && light.state.segments ? light.state.segments : null

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Paint" description="Tap or drag across the strip to paint with the chosen color.">
        <div className="flex flex-col gap-4">
          <div
            role="group"
            aria-label={`Strip with ${count} segments`}
            className="grid touch-none gap-[3px] select-none"
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              painting.current = true
              paintAt(event)
            }}
            onPointerMove={(event) => {
              if (painting.current) paintAt(event)
            }}
            onPointerUp={() => {
              painting.current = false
            }}
            onPointerCancel={() => {
              painting.current = false
            }}
          >
            {cells.map((color, index) => (
              <div key={index} className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    "h-16 w-full border border-black/10 md:h-20 dark:border-white/10",
                    index === 0 && "rounded-l-lg",
                    index === count - 1 && "rounded-r-lg",
                  )}
                  style={{ background: color }}
                />
                <span className="font-data text-[10px] text-text-3">{index + 1}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ColorField label="Brush color" value={brush} onChange={setBrush} />
            <Swatches size="small" value={brush} onPick={setBrush} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setCells(Array.from({ length: count }, () => brush))}>
              <PaintBucketIcon />
              Fill all
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCells(rainbow(count))}>
              <RainbowIcon />
              Rainbow
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCells((previous) => [...previous].reverse())}>
              <ArrowLeftRightIcon />
              Reverse
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCells((previous) => [previous[previous.length - 1], ...previous.slice(0, -1)])}
            >
              <RotateCwIcon />
              Shift
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 p-3">
            <span className="text-[13px] font-medium text-text-2">Gradient from</span>
            <ColorField label="Gradient start" value={from} onChange={setFrom} showHex={false} />
            <span className="text-[13px] font-medium text-text-2">to</span>
            <ColorField label="Gradient end" value={to} onChange={setTo} showHex={false} />
            <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setCells(gradientBetween(from, to, count))}>
              <BlendIcon />
              Gradient
            </Button>
          </div>
          <Button onClick={() => void apply()} disabled={busy} className="self-stretch sm:self-start">
            <SendIcon />
            Apply to the light
          </Button>
        </div>
      </Panel>
      <Panel
        title="On the light now"
        description={current ? `${count} segments` : "The light is not showing segment colors."}
        actions={
          current ? (
            <Button variant="ghost" size="sm" onClick={() => setCells(resample(current, count))}>
              <DownloadIcon />
              Load
            </Button>
          ) : null
        }
      >
        <Strip colors={current ?? []} className="h-4" />
      </Panel>
    </div>
  )
}
