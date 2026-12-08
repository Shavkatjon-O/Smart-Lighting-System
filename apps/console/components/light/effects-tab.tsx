"use client"

import * as React from "react"
import { CircleAlertIcon, PlayIcon, SquareIcon } from "lucide-react"

import { EffectParams } from "@/components/controls/effect-params"
import { EffectPreview } from "@/components/controls/effect-preview"
import { EmptyState, LoadingState, Panel } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { defaultParams, effectDuration, groupByCategory, mergeParams } from "@/lib/effects"
import { formatDuration } from "@/lib/format"
import { useNowSeconds } from "@/lib/hooks"
import { act, effectsResource, stopLight } from "@/lib/store"
import type { EffectInfo, EffectState, Light } from "@/lib/types"
import { cn } from "@/lib/utils"

export function stopEffect(light: Light) {
  return stopLight(light.id)
}

function RunningPanel({ light, state, effect }: { light: Light; state: EffectState; effect: EffectInfo | undefined }) {
  const now = useNowSeconds()
  const elapsed = now > 0 ? Math.max(0, now - state.started) : 0
  const duration = effect ? effectDuration(effect, state.params) : null
  const progress = duration ? Math.min(1, elapsed / duration) : null
  return (
    <section
      aria-label="Running effect"
      className="flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-[13px] text-text-3">Running</span>
          <span className="truncate text-[17px] font-semibold text-foreground">{effect?.title ?? state.name}</span>
        </div>
        <Button variant="outline" size="sm" onClick={() => void stopEffect(light)}>
          <SquareIcon className="size-3.5 fill-current" />
          Stop
        </Button>
      </div>
      {effect ? (
        <EffectPreview effect={effect} params={state.params} segments={light.segments || 15} started={state.started} className="h-4" />
      ) : null}
      <div className="flex items-center justify-between gap-3 text-[13px] text-text-2">
        <span className="font-data">{formatDuration(elapsed)}</span>
        {duration ? (
          <span className="font-data">
            {progress !== null && progress >= 1 ? "Finishing" : `${formatDuration(duration - elapsed)} left of ${formatDuration(duration)}`}
          </span>
        ) : (
          <span>Runs until you change the light</span>
        )}
      </div>
      {progress !== null ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
          <div className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
        </div>
      ) : null}
    </section>
  )
}

function EffectTile({
  effect,
  segments,
  running,
  onOpen,
}: {
  effect: EffectInfo
  segments: number
  running: boolean
  onOpen: () => void
}) {
  const params = React.useMemo(() => defaultParams(effect), [effect])
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-2xl border bg-surface p-3 text-left transition-colors hover:border-hairline-strong active:bg-surface-2 sm:p-3.5",
        running ? "border-primary" : "border-hairline",
      )}
    >
      <EffectPreview effect={effect} params={params} segments={segments} />
      <span className="flex flex-col gap-0.5">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold text-foreground">
          <span className="truncate">{effect.title}</span>
          {running ? <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">Running</span> : null}
        </span>
        <span className="line-clamp-2 text-[12px] text-text-3 sm:text-[13px]">{effect.description}</span>
      </span>
    </button>
  )
}

function EffectDialog({
  light,
  effect,
  initial,
  open,
  onOpenChange,
}: {
  light: Light
  effect: EffectInfo
  initial: Record<string, unknown>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [values, setValues] = React.useState(initial)
  const [busy, setBusy] = React.useState(false)
  const start = async () => {
    setBusy(true)
    const ok = await act(light.id, { kind: "effect", effect: effect.name, params: values })
    setBusy(false)
    if (ok) onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{effect.title}</DialogTitle>
          <DialogDescription>{effect.description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <EffectPreview effect={effect} params={values} segments={light.segments || 15} className="h-5" />
          <EffectParams effect={effect} values={values} onChange={setValues} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setValues(defaultParams(effect))}>
            Reset to defaults
          </Button>
          <Button onClick={() => void start()} disabled={busy}>
            <PlayIcon className="fill-current" />
            Start
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function EffectsTab({ light }: { light: Light }) {
  const { data: effects, error } = effectsResource.use()
  const [open, setOpen] = React.useState<{ effect: EffectInfo; initial: Record<string, unknown> } | null>(null)
  const state = light.state.mode === "effect" && light.state.effect ? light.state.effect : null
  const running = state && light.running ? state : null

  if (!effects) {
    if (error) {
      return (
        <EmptyState icon={<CircleAlertIcon />} title="Could not load the effects">
          <span>{error}</span>
          <Button variant="outline" onClick={() => void effectsResource.load()}>
            Try again
          </Button>
        </EmptyState>
      )
    }
    return <LoadingState label="Loading effects" />
  }

  const segments = light.segments || 15
  const runningEffect = running ? effects.find((item) => item.name === running.name) : undefined

  return (
    <div className="flex flex-col gap-6">
      {running ? <RunningPanel light={light} state={running} effect={runningEffect} /> : null}
      {groupByCategory(effects).map((group) => (
        <section key={group.category} aria-label={group.category} className="flex flex-col gap-2.5">
          <h3 className="text-[15px] font-semibold text-foreground">{group.category}</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
            {group.effects.map((effect) => (
              <EffectTile
                key={effect.name}
                effect={effect}
                segments={segments}
                running={running?.name === effect.name}
                onOpen={() =>
                  setOpen({
                    effect,
                    initial: mergeParams(effect, state?.name === effect.name ? state.params : undefined),
                  })
                }
              />
            ))}
          </div>
        </section>
      ))}
      {open ? (
        <EffectDialog
          key={open.effect.name}
          light={light}
          effect={open.effect}
          initial={open.initial}
          open
          onOpenChange={(value) => {
            if (!value) setOpen(null)
          }}
        />
      ) : null}
      {!light.capabilities.realtime ? (
        <Panel>
          <p className="text-[13px] text-text-3">
            This light has no real-time mode, so effects show one color at a time instead of a moving pattern.
          </p>
        </Panel>
      ) : null}
    </div>
  )
}
