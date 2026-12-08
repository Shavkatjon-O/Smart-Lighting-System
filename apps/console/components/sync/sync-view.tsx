"use client"

import * as React from "react"
import { CircleAlertIcon, SaveIcon } from "lucide-react"
import { toast } from "sonner"

import { LightSyncCard } from "@/components/sync/light-sync-card"
import { PicturePanel } from "@/components/sync/picture-panel"
import { SourcePanel } from "@/components/sync/source-panel"
import { stopScreenSync } from "@/components/sync/stop-sync"
import { SyncHero } from "@/components/sync/sync-hero"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { EmptyState, LoadingState, Panel, Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { useLights } from "@/lib/store"
import { loadSync, saveSyncSettings, startSync, useSync, useSyncFrames } from "@/lib/sync"
import {
  cleanSettings,
  defaultLightSettings,
  lightEntries,
  sameSettings,
  settingsProblem,
  sourceAspect,
  syncableLights,
} from "@/lib/sync-settings"
import type { Light, SyncLightSettings, SyncSettings, SyncView as SyncViewData } from "@/lib/types"
import { cn } from "@/lib/utils"

function LightsPanel({
  lights,
  entries,
  view,
  frames,
  onEntries,
}: {
  lights: Light[]
  entries: SyncLightSettings[]
  view: SyncViewData
  frames: Record<string, string[]>
  onEntries: (entries: SyncLightSettings[]) => void
}) {
  const candidates = syncableLights(lights)
  const others = lights.filter((light) => !candidates.includes(light))
  const aspect = sourceAspect(view.source)

  const toggle = (light: Light, on: boolean) => {
    const rest = entries.filter((entry) => entry.light_id !== light.id)
    const next = on ? [...rest, defaultLightSettings(light.id)] : rest
    const order = new Map(candidates.map((item, index) => [item.id, index]))
    onEntries(next.sort((a, b) => (order.get(a.light_id) ?? 0) - (order.get(b.light_id) ?? 0)))
  }

  return (
    <Panel title="Lights" description="Choose the lights that follow the screen and how each strip lines up with it.">
      {candidates.length === 0 ? (
        <p className="text-[14px] text-text-3">
          No light here can take real-time colors, which screen sync needs. Light strips with segments usually can.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {candidates.map((light) => {
            const entry = entries.find((item) => item.light_id === light.id) ?? null
            const driven = view.lights.includes(light.id)
            return (
              <LightSyncCard
                key={light.id}
                light={light}
                entry={entry}
                aspect={aspect}
                colors={driven ? (frames[String(light.id)] ?? null) : null}
                driven={driven}
                locked={entry !== null && entries.length === 1}
                onToggle={(on) => toggle(light, on)}
                onChange={(next) => onEntries(entries.map((item) => (item.light_id === next.light_id ? next : item)))}
              />
            )
          })}
          {others.length > 0 ? (
            <p className="text-[12px] text-text-3">
              {others.map((light) => light.name).join(", ")} cannot take real-time colors, so {others.length === 1 ? "it stays" : "they stay"}{" "}
              out of screen sync.
            </p>
          ) : null}
        </div>
      )}
    </Panel>
  )
}

export function SyncView() {
  const { view, error, action } = useSync()
  const { lights, loaded } = useLights()
  const frames = useSyncFrames()
  const [draft, setDraft] = React.useState<SyncSettings | null>(null)

  if (!view || !loaded) {
    return (
      <>
        <PageHeader title="Screen sync" subtitle="The lights follow your screen" />
        {error && !view ? (
          <EmptyState icon={<CircleAlertIcon />} title="Could not load screen sync">
            <span>{error}</span>
            <Button variant="outline" onClick={() => void loadSync()}>
              Try again
            </Button>
          </EmptyState>
        ) : (
          <LoadingState label="Loading screen sync" />
        )}
      </>
    )
  }

  const settings = draft ?? view.settings
  const entries = lightEntries(settings, lights)
  const problem = settingsProblem(settings, lights)
  const dirty = draft !== null && !sameSettings(cleanSettings(draft, lights), cleanSettings(view.settings, lights))
  const canStart = syncableLights(lights).length > 0

  const change = (patch: Partial<SyncSettings>) => setDraft({ ...settings, ...patch })

  const save = async (): Promise<boolean> => {
    if (problem) {
      toast.error(problem)
      return false
    }
    const ok = await saveSyncSettings(cleanSettings(settings, lights))
    if (ok) setDraft(null)
    return ok
  }

  const start = async () => {
    if (dirty && !(await save())) return
    await startSync()
  }

  return (
    <>
      <PageHeader
        title="Screen sync"
        subtitle="The lights follow your screen"
        actions={
          dirty ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={action === "save"}>
                Discard
              </Button>
              <Button size="sm" onClick={() => void save()} disabled={action === "save" || Boolean(problem)}>
                {action === "save" ? <Spinner className="text-primary-foreground" /> : null}
                Save
              </Button>
            </>
          ) : null
        }
      />
      <PageBody className="flex flex-col gap-4">
        <SyncHero
          view={view}
          lights={lights}
          frames={frames}
          action={action}
          canStart={canStart}
          onStart={() => void start()}
          onStop={() => void stopScreenSync()}
        />
        {dirty ? (
          <p
            className={cn(
              "flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-[13px]",
              problem ? "text-danger" : "text-text-2",
            )}
            role="status"
          >
            {problem ? (
              <CircleAlertIcon className="size-4 shrink-0" aria-hidden />
            ) : (
              <SaveIcon className="size-4 shrink-0" aria-hidden />
            )}
            {problem ?? "You have changes that are not saved yet. The lights use them after you save."}
          </p>
        ) : null}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start">
          <div className="lg:col-start-2 lg:row-start-1">
            <SourcePanel sources={view.sources} active={view.source} />
          </div>
          <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <LightsPanel
              lights={lights}
              entries={entries}
              view={view}
              frames={frames}
              onEntries={(next) => change({ lights: next })}
            />
          </div>
          <div className="lg:col-start-2 lg:row-start-2">
            <PicturePanel settings={settings} onChange={change} />
          </div>
        </div>
      </PageBody>
    </>
  )
}
