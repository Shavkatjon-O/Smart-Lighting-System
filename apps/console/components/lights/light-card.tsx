"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"

import { BrightnessSlider } from "@/components/controls/level-slider"
import { LightStrip } from "@/components/lights/light-strip"
import { StatusDot } from "@/components/shell/primitives"
import { StopSyncButton } from "@/components/sync/stop-sync"
import { Switch } from "@/components/ui/switch"
import { cssGradient } from "@/lib/color"
import { accentFill, modeLabel } from "@/lib/format"
import { act, effectsResource, musicModesResource } from "@/lib/store"
import { useSyncColors } from "@/lib/sync"
import type { Light } from "@/lib/types"
import { cn } from "@/lib/utils"

export function lightHref(id: number): string {
  return `/light/?id=${id}`
}

export function LightCard({ light }: { light: Light }) {
  const { data: effects } = effectsResource.use()
  const { data: modes } = musicModesResource.use()
  const on = light.online && light.state.on
  const syncing = on && light.state.mode === "sync"
  const syncColors = useSyncColors(light.id)
  const accent = syncing && syncColors && syncColors.length > 0 ? cssGradient(syncColors, "180deg") : accentFill(light)
  const reachable = light.online || Boolean(light.address)

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl border border-hairline bg-surface transition-colors",
        !light.online && "bg-surface/60",
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1 transition-colors"
        style={{ background: accent ?? "transparent" }}
      />
      <div className="flex items-center gap-3 px-4 pt-4 pl-5">
        <Link href={lightHref(light.id)} className="group flex min-w-0 flex-1 flex-col gap-0.5 rounded-md">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-[16px] font-semibold text-foreground">{light.name}</span>
            <ChevronRightIcon
              aria-hidden
              className="size-4 shrink-0 text-text-3 transition-transform group-hover:translate-x-0.5"
            />
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-text-3">
            <StatusDot online={light.online} />
            <span className="truncate">
              {light.room ? `${light.room}, ` : ""}
              {modeLabel(light, effects, modes)}
            </span>
          </span>
        </Link>
        <Switch
          aria-label={`${light.name} power`}
          checked={on}
          disabled={!reachable}
          onCheckedChange={(checked) => void act(light.id, { kind: "power", on: checked })}
        />
      </div>
      <div className="px-4 pt-3.5 pl-5">
        <LightStrip light={light} />
      </div>
      {syncing ? (
        <div className="px-4 pt-3 pl-5">
          <StopSyncButton />
        </div>
      ) : null}
      <div className="px-4 pt-2 pb-3 pl-5">
        <BrightnessSlider
          compact
          value={light.state.brightness}
          disabled={!reachable}
          onSend={(value) => void act(light.id, { kind: "brightness", value })}
        />
      </div>
    </article>
  )
}
