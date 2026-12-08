"use client"

import { MonitorOffIcon, PlayIcon } from "lucide-react"

import { Strip } from "@/components/controls/strip"
import { stripCells } from "@/components/lights/light-strip"
import { Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { countLabel } from "@/lib/format"
import type { SyncAction } from "@/lib/sync"
import type { Light, SyncView } from "@/lib/types"

function headline(view: SyncView): { title: string; text: string } {
  if (!view.enabled) {
    return { title: "Screen sync is off", text: "Start it and the lights follow what is on your screen." }
  }
  if (view.running && view.source) {
    return {
      title: `Following ${view.source.name}`,
      text: `${countLabel(view.lights.length, "light")} in sync, the picture arrives ${view.source.fps.toFixed(1)} times a second.`,
    }
  }
  if (view.source) {
    return { title: `Waiting for ${view.source.name}`, text: "The source is connected, the first picture has not arrived yet." }
  }
  return {
    title: "Waiting for a picture",
    text: "Screen sync is on. Start the screen agent on your computer or share this screen below.",
  }
}

export function SyncHero({
  view,
  lights,
  frames,
  action,
  canStart,
  onStart,
  onStop,
}: {
  view: SyncView
  lights: Light[]
  frames: Record<string, string[]>
  action: SyncAction
  canStart: boolean
  onStart: () => void
  onStop: () => void
}) {
  const { title, text } = headline(view)
  const driven = view.lights
    .map((id) => lights.find((light) => light.id === id))
    .filter((light): light is Light => Boolean(light))
  const busy = action !== null
  return (
    <section aria-label="Screen sync" className="flex flex-col gap-4 rounded-2xl border border-hairline bg-surface p-4 md:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1" aria-live="polite">
          <h2 className="text-[19px] font-semibold text-foreground">{title}</h2>
          <p className="text-[14px] text-text-2">{text}</p>
        </div>
        {view.enabled ? (
          <Button variant="outline" className="h-12 shrink-0 px-5 text-[15px] md:h-11 md:text-[14px]" disabled={busy} onClick={onStop}>
            {action === "stop" ? <Spinner /> : <MonitorOffIcon />}
            Stop screen sync
          </Button>
        ) : (
          <Button className="h-12 shrink-0 px-5 text-[15px] md:h-11 md:text-[14px]" disabled={busy || !canStart} onClick={onStart}>
            {action === "start" || action === "save" ? <Spinner className="text-primary-foreground" /> : <PlayIcon />}
            Start screen sync
          </Button>
        )}
      </div>
      {driven.length > 0 ? (
        <ul aria-label="What the lights show" className="flex flex-col gap-3 border-t border-hairline pt-4">
          {driven.map((light) => (
            <li key={light.id} className="flex flex-col gap-1.5">
              <span className="text-[13px] text-text-2">{light.name}</span>
              <Strip colors={frames[String(light.id)] ?? stripCells(light)} className="h-4" />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
