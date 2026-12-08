"use client"

import { EffectPreview } from "@/components/controls/effect-preview"
import { Strip } from "@/components/controls/strip"
import { stateColors } from "@/lib/format"
import { effectsResource } from "@/lib/store"
import type { Light } from "@/lib/types"
import { cn } from "@/lib/utils"

function RunningEffect({ light, className }: { light: Light; className?: string }) {
  const { data: effects } = effectsResource.use()
  const state = light.state.effect
  const effect = effects?.find((item) => item.name === state?.name)
  if (!effect || !state) return <Strip colors={stateColors(light)} className={className} />
  return (
    <EffectPreview
      effect={effect}
      params={state.params}
      segments={light.segments || 15}
      started={state.started}
      className={cn("h-2", className)}
    />
  )
}

export function stripCells(light: Light): string[] {
  const colors = stateColors(light)
  if (light.state.mode === "segments" || colors.length !== 1) return colors
  return Array.from({ length: Math.max(1, light.segments || 1) }, () => colors[0])
}

export function LightStrip({ light, className }: { light: Light; className?: string }) {
  const off = !light.online || !light.state.on
  if (!off && light.state.mode === "effect" && light.running) {
    return <RunningEffect light={light} className={className} />
  }
  return <Strip colors={stripCells(light)} dim={off} className={className} />
}
