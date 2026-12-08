"use client"

import * as React from "react"
import Image from "next/image"
import { BlendIcon, PaletteIcon, RainbowIcon, SearchIcon } from "lucide-react"

import { ColorField, ColorPicker } from "@/components/controls/color-field"
import { ColorsList } from "@/components/controls/colors-list"
import { EffectParams } from "@/components/controls/effect-params"
import { EffectPreview } from "@/components/controls/effect-preview"
import { KelvinSlider } from "@/components/controls/kelvin-slider"
import { Strip } from "@/components/controls/strip"
import { ActionSwatch } from "@/components/looks/look-swatch"
import { KELVIN_PRESETS } from "@/components/light/white-tab"
import { ChoiceChip, Field, LoadingState, Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { gradientBetween, kelvinToHex, rainbow } from "@/lib/color"
import { defaultParams, groupByCategory, mergeParams } from "@/lib/effects"
import { DEFAULT_MUSIC_MODE, DEFAULT_SENSITIVITY, formatKelvin } from "@/lib/format"
import { effectsResource, looksResource, musicModesResource, useLights, useScenes } from "@/lib/store"
import type { Action, ActionKind, EffectInfo, Light } from "@/lib/types"
import { cn } from "@/lib/utils"

const KINDS: { kind: ActionKind; label: string }[] = [
  { kind: "power", label: "Power" },
  { kind: "brightness", label: "Brightness" },
  { kind: "color", label: "Color" },
  { kind: "white", label: "White" },
  { kind: "segments", label: "Segments" },
  { kind: "effect", label: "Effect" },
  { kind: "scene", label: "Scene" },
  { kind: "music", label: "Music" },
  { kind: "flash", label: "Flash" },
  { kind: "look", label: "Look" },
]

export function defaultAction(kind: ActionKind, effects?: EffectInfo[] | null): Action {
  switch (kind) {
    case "power":
      return { kind: "power", on: true }
    case "brightness":
      return { kind: "brightness", value: 60 }
    case "color":
      return { kind: "color", color: "#ff7a00" }
    case "white":
      return { kind: "white", kelvin: 2700 }
    case "segments":
      return { kind: "segments", colors: rainbow(15) }
    case "effect": {
      const first = effects?.[0]
      return { kind: "effect", effect: first?.name ?? "rainbow", params: first ? defaultParams(first) : {} }
    }
    case "scene":
      return { kind: "scene", code: -1, name: "" }
    case "music":
      return { kind: "music", mode: DEFAULT_MUSIC_MODE, sensitivity: DEFAULT_SENSITIVITY }
    case "flash":
      return { kind: "flash", color: "#ff2a1a", times: 3, period: 0.6 }
    case "look":
      return { kind: "look", look_id: -1 }
  }
}

export function actionProblem(action: Action): string | null {
  if (action.kind === "scene" && action.code < 0) return "Pick a scene"
  if (action.kind === "look" && action.look_id < 0) return "Pick a look"
  if (action.kind === "segments" && action.colors.length === 0) return "Add at least one color"
  if (action.kind === "effect" && !action.effect) return "Pick an effect"
  return null
}

export function cleanAction(action: Action): Action {
  if ("brightness" in action && (action.brightness === null || action.brightness === undefined)) {
    const rest = { ...action }
    delete rest.brightness
    return rest
  }
  return action
}

function OptionalBrightness({
  value,
  onChange,
}: {
  value: number | null | undefined
  onChange: (value: number | null) => void
}) {
  const enabled = typeof value === "number"
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface-2 p-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="action-brightness" className="text-[14px] font-medium text-foreground">
          Also set brightness
        </label>
        <Switch id="action-brightness" checked={enabled} onCheckedChange={(checked) => onChange(checked ? 80 : null)} />
      </div>
      {enabled ? (
        <div className="flex items-center gap-3">
          <Slider
            aria-label="Brightness"
            min={1}
            max={100}
            step={1}
            value={[value]}
            onValueChange={([next]) => onChange(next)}
          />
          <span className="w-12 shrink-0 text-right font-data text-[13px] text-text-2">{value}%</span>
        </div>
      ) : null}
    </div>
  )
}

function NumberSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  onChange: (value: number) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-text-2">{label}</span>
        <span className="font-data text-[13px] text-text-2">{format(value)}</span>
      </div>
      <Slider aria-label={label} min={min} max={max} step={step} value={[value]} onValueChange={([next]) => onChange(next)} />
    </div>
  )
}

function EffectFields({
  action,
  onChange,
}: {
  action: Extract<Action, { kind: "effect" }>
  onChange: (action: Action) => void
}) {
  const { data: effects } = effectsResource.use()
  if (!effects) return <LoadingState label="Loading effects" className="min-h-24" />
  const effect = effects.find((item) => item.name === action.effect)
  return (
    <div className="flex flex-col gap-5">
      {groupByCategory(effects).map((group) => (
        <div key={group.category} className="flex flex-col gap-2">
          <span className="text-[12px] text-text-3">{group.category}</span>
          <div className="flex flex-wrap gap-2">
            {group.effects.map((item) => (
              <ChoiceChip
                key={item.name}
                selected={item.name === action.effect}
                onClick={() =>
                  onChange({ ...action, effect: item.name, params: mergeParams(item, item.name === action.effect ? action.params : undefined) })
                }
              >
                {item.title}
              </ChoiceChip>
            ))}
          </div>
        </div>
      ))}
      {effect ? (
        <div className="flex flex-col gap-4 rounded-xl border border-hairline p-3">
          <EffectPreview effect={effect} params={action.params} className="h-4" />
          <EffectParams effect={effect} values={mergeParams(effect, action.params)} onChange={(params) => onChange({ ...action, params })} />
        </div>
      ) : null}
      <OptionalBrightness value={action.brightness} onChange={(brightness) => onChange({ ...action, brightness })} />
    </div>
  )
}

function SceneList({
  light,
  action,
  onChange,
}: {
  light: Light
  action: Extract<Action, { kind: "scene" }>
  onChange: (action: Action) => void
}) {
  const { data: scenes, error, loading } = useScenes(light.id, light.model)
  const [query, setQuery] = React.useState("")
  const words = query.trim().toLowerCase()
  const filtered = (scenes ?? []).filter(
    (scene) => words === "" || scene.name.toLowerCase().includes(words) || scene.category.toLowerCase().includes(words),
  )
  if (!scenes) {
    if (error) return <p className="text-[13px] text-danger">{error}</p>
    return loading ? <LoadingState label="Loading scenes" className="min-h-24" /> : null
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" />
        <Input
          type="search"
          aria-label="Search scenes"
          placeholder="Search scenes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="pl-9"
        />
      </div>
      <div role="listbox" aria-label="Scenes" className="flex max-h-72 flex-col overflow-y-auto overscroll-contain rounded-xl border border-hairline">
        {filtered.map((scene) => {
          const selected = scene.code === action.code && (scene.parameter ?? null) === (action.parameter ?? null)
          return (
            <button
              key={scene.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() =>
                onChange({ ...action, code: scene.code, name: scene.name, parameter: scene.parameter })
              }
              className={cn(
                "flex items-center gap-3 border-b border-hairline px-3 py-2 text-left last:border-b-0 hover:bg-surface-2",
                selected && "bg-surface-2",
              )}
            >
              <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-2">
                {scene.icon ? (
                  <Image src={scene.icon} alt="" width={32} height={32} unoptimized className="size-8 object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <PaletteIcon aria-hidden className="size-4 text-text-3" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] text-foreground">{scene.name}</span>
                <span className="truncate text-[12px] text-text-3">{scene.category}</span>
              </span>
              {selected ? <span className="text-[12px] font-medium text-text-2">Chosen</span> : null}
            </button>
          )
        })}
        {filtered.length === 0 ? <p className="px-3 py-4 text-[13px] text-text-3">No scenes match.</p> : null}
      </div>
    </div>
  )
}

function SceneFields({
  action,
  onChange,
}: {
  action: Extract<Action, { kind: "scene" }>
  onChange: (action: Action) => void
}) {
  const { lights } = useLights()
  const capable = lights.filter((light) => light.capabilities.scenes)
  const [lightId, setLightId] = React.useState<number | null>(capable[0]?.id ?? null)
  const light = capable.find((item) => item.id === lightId) ?? capable[0] ?? null
  if (!light) {
    return <p className="text-[13px] text-text-3">None of the lights has a scene catalog. Scenes need an RGBIC strip.</p>
  }
  return (
    <div className="flex flex-col gap-4">
      {action.code >= 0 ? (
        <p className="text-[14px] text-foreground">
          Chosen: <span className="font-medium">{action.name || `Scene ${action.code}`}</span>
        </p>
      ) : (
        <p className="text-[13px] text-text-3">Pick a scene from the catalog.</p>
      )}
      {capable.length > 1 ? (
        <Field label="Catalog of">
          <Select value={String(light.id)} onValueChange={(value) => setLightId(Number(value))}>
            <SelectTrigger aria-label="Catalog of">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {capable.map((item) => (
                <SelectItem key={item.id} value={String(item.id)}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      <SceneList key={light.id} light={light} action={action} onChange={onChange} />
      <OptionalBrightness value={action.brightness} onChange={(brightness) => onChange({ ...action, brightness })} />
    </div>
  )
}

function MusicFields({
  action,
  onChange,
}: {
  action: Extract<Action, { kind: "music" }>
  onChange: (action: Action) => void
}) {
  const { data: modes } = musicModesResource.use()
  return (
    <div className="flex flex-col gap-5">
      {modes ? (
        <div role="group" aria-label="Mode" className="flex flex-wrap gap-2">
          {modes.map((item) => (
            <ChoiceChip key={item.code} selected={item.code === action.mode} onClick={() => onChange({ ...action, mode: item.code })}>
              {item.name}
            </ChoiceChip>
          ))}
        </div>
      ) : (
        <Spinner />
      )}
      <NumberSlider
        label="Sensitivity"
        value={action.sensitivity}
        min={0}
        max={100}
        step={1}
        format={(value) => `${value}%`}
        onChange={(sensitivity) => onChange({ ...action, sensitivity })}
      />
      <p className="text-[12px] text-text-3">The strip listens with its own microphone.</p>
    </div>
  )
}

function LookFields({
  action,
  onChange,
}: {
  action: Extract<Action, { kind: "look" }>
  onChange: (action: Action) => void
}) {
  const { data: looks } = looksResource.use()
  if (!looks) return <LoadingState label="Loading looks" className="min-h-24" />
  if (looks.length === 0) return <p className="text-[13px] text-text-3">No looks yet. Save one from a light first.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {looks.map((look) => (
        <ChoiceChip key={look.id} selected={look.id === action.look_id} onClick={() => onChange({ ...action, look_id: look.id })}>
          <ActionSwatch action={look.action} className="size-4" />
          {look.name}
        </ChoiceChip>
      ))}
    </div>
  )
}

function SegmentFields({
  action,
  onChange,
}: {
  action: Extract<Action, { kind: "segments" }>
  onChange: (action: Action) => void
}) {
  const [from, setFrom] = React.useState("#ff3c00")
  const [to, setTo] = React.useState("#2f6bff")
  return (
    <div className="flex flex-col gap-4">
      <Strip colors={action.colors} className="h-4" />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...action, colors: rainbow(15) })}>
          <RainbowIcon />
          Rainbow
        </Button>
        <span className="ml-1 text-[13px] text-text-2">Gradient from</span>
        <ColorField label="Gradient start" value={from} onChange={setFrom} showHex={false} />
        <span className="text-[13px] text-text-2">to</span>
        <ColorField label="Gradient end" value={to} onChange={setTo} showHex={false} />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange({ ...action, colors: gradientBetween(from, to, 15) })}
        >
          <BlendIcon />
          Gradient
        </Button>
      </div>
      <ColorsList label="Segment" value={action.colors} max={15} onChange={(colors) => onChange({ ...action, colors })} />
      <p className="text-[12px] text-text-3">Colors are stretched to fit the segment count of each light.</p>
      <OptionalBrightness value={action.brightness} onChange={(brightness) => onChange({ ...action, brightness })} />
    </div>
  )
}

function Fields({ action, onChange }: { action: Action; onChange: (action: Action) => void }) {
  switch (action.kind) {
    case "power":
      return (
        <div role="group" aria-label="Power" className="flex gap-2">
          <ChoiceChip selected={action.on} onClick={() => onChange({ kind: "power", on: true })}>
            Turn on
          </ChoiceChip>
          <ChoiceChip selected={!action.on} onClick={() => onChange({ kind: "power", on: false })}>
            Turn off
          </ChoiceChip>
        </div>
      )
    case "brightness":
      return (
        <NumberSlider
          label="Brightness"
          value={action.value}
          min={1}
          max={100}
          step={1}
          format={(value) => `${value}%`}
          onChange={(value) => onChange({ kind: "brightness", value })}
        />
      )
    case "color":
      return (
        <div className="flex flex-col gap-4">
          <ColorPicker value={action.color} onChange={(color) => onChange({ ...action, color })} />
          <OptionalBrightness value={action.brightness} onChange={(brightness) => onChange({ ...action, brightness })} />
        </div>
      )
    case "white":
      return (
        <div className="flex flex-col gap-4">
          <KelvinSlider value={action.kelvin} min={2000} max={9000} onSend={(kelvin) => onChange({ ...action, kelvin })} />
          <div className="flex flex-wrap gap-2">
            {KELVIN_PRESETS.map((preset) => (
              <ChoiceChip
                key={preset.kelvin}
                selected={action.kelvin === preset.kelvin}
                onClick={() => onChange({ ...action, kelvin: preset.kelvin })}
              >
                <span
                  aria-hidden
                  className="size-4 rounded-full border border-black/10 dark:border-white/15"
                  style={{ background: kelvinToHex(preset.kelvin) }}
                />
                {preset.label} {formatKelvin(preset.kelvin)}
              </ChoiceChip>
            ))}
          </div>
          <OptionalBrightness value={action.brightness} onChange={(brightness) => onChange({ ...action, brightness })} />
        </div>
      )
    case "segments":
      return <SegmentFields action={action} onChange={onChange} />
    case "effect":
      return <EffectFields action={action} onChange={onChange} />
    case "scene":
      return <SceneFields action={action} onChange={onChange} />
    case "music":
      return <MusicFields action={action} onChange={onChange} />
    case "flash":
      return (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-text-2">Color</span>
            <ColorField label="Flash color" value={action.color} onChange={(color) => onChange({ ...action, color })} />
          </div>
          <NumberSlider
            label="Times"
            value={action.times}
            min={1}
            max={20}
            step={1}
            format={(value) => String(value)}
            onChange={(times) => onChange({ ...action, times })}
          />
          <NumberSlider
            label="Seconds per flash"
            value={action.period}
            min={0.2}
            max={5}
            step={0.1}
            format={(value) => value.toFixed(1)}
            onChange={(period) => onChange({ ...action, period: Math.round(period * 10) / 10 })}
          />
          <p className="text-[12px] text-text-3">After flashing, each light goes back to what it showed before.</p>
        </div>
      )
    case "look":
      return <LookFields action={action} onChange={onChange} />
  }
}

export function ActionBuilder({
  value,
  onChange,
  allowLook = true,
}: {
  value: Action
  onChange: (action: Action) => void
  allowLook?: boolean
}) {
  const { data: effects } = effectsResource.use()
  const [drafts, setDrafts] = React.useState<Partial<Record<ActionKind, Action>>>(() => ({ [value.kind]: value }))
  const kinds = KINDS.filter((item) => allowLook || item.kind !== "look")

  const update = (action: Action) => {
    setDrafts((previous) => ({ ...previous, [action.kind]: action }))
    onChange(action)
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="What to do" className="flex flex-wrap gap-2">
        {kinds.map((item) => (
          <ChoiceChip
            key={item.kind}
            selected={value.kind === item.kind}
            onClick={() => {
              if (item.kind === value.kind) return
              onChange(drafts[item.kind] ?? defaultAction(item.kind, effects))
            }}
          >
            {item.label}
          </ChoiceChip>
        ))}
      </div>
      <div className="rounded-2xl border border-hairline p-4">
        <Fields action={value} onChange={update} />
      </div>
    </div>
  )
}
