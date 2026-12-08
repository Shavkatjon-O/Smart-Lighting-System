"use client"

import * as React from "react"
import { Columns3Icon, FrameIcon, SquareIcon } from "lucide-react"

import { LayoutPreview } from "@/components/sync/layout-preview"
import { SettingSlider } from "@/components/sync/setting-slider"
import { ChoiceChip } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { countLabel } from "@/lib/format"
import {
  DEPTH_RANGE,
  FRAME_SIDES,
  defaultFrame,
  frameCounts,
  frameTotal,
  segmentCount,
} from "@/lib/sync-settings"
import type { Light, SyncEdge, SyncFrameCounts, SyncLayout, SyncLightSettings } from "@/lib/types"
import { cn } from "@/lib/utils"

const LAYOUTS: { value: SyncLayout; label: string; icon: React.ReactNode; hint: string }[] = [
  {
    value: "columns",
    label: "Columns",
    icon: <Columns3Icon />,
    hint: "Each segment follows a vertical slice of the screen, from left to right.",
  },
  {
    value: "frame",
    label: "Frame",
    icon: <FrameIcon />,
    hint: "The segments run around the edge of the screen, for a strip on the back of a monitor or TV.",
  },
  {
    value: "average",
    label: "Average",
    icon: <SquareIcon />,
    hint: "The whole strip shows the average color of the screen.",
  },
]

const EDGES: { value: SyncEdge; label: string }[] = [
  { value: "full", label: "Whole height" },
  { value: "top", label: "Top band" },
  { value: "bottom", label: "Bottom band" },
]

function percent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function FrameCounts({
  light,
  counts,
  aspect,
  onChange,
}: {
  light: Light
  counts: SyncFrameCounts
  aspect: number
  onChange: (counts: SyncFrameCounts) => void
}) {
  const segments = segmentCount(light)
  const total = frameTotal(counts)
  const id = React.useId()
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-medium text-text-2">Segments on each side</span>
      <div className="grid grid-cols-4 gap-2">
        {FRAME_SIDES.map((side) => (
          <div key={side.key} className="flex flex-col gap-1">
            <label htmlFor={`${id}-${side.key}`} className="text-[12px] text-text-3">
              {side.label}
            </label>
            <Input
              id={`${id}-${side.key}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={80}
              value={counts[side.key]}
              onChange={(event) =>
                onChange({ ...counts, [side.key]: Math.max(0, Math.min(80, Math.round(Number(event.target.value) || 0))) })
              }
              className="px-2 text-center font-data"
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("text-[12px]", total === segments ? "text-text-3" : "text-danger")} aria-live="polite">
          {total === segments
            ? `All ${segments} segments placed`
            : `${total} of ${segments} segments placed, ${total > segments ? "too many" : "some are missing"}`}
        </span>
        <Button type="button" variant="ghost" size="xs" onClick={() => onChange(defaultFrame(segments, aspect))}>
          Spread evenly
        </Button>
      </div>
    </div>
  )
}

export function LightSyncCard({
  light,
  entry,
  aspect,
  colors,
  driven,
  locked,
  onToggle,
  onChange,
}: {
  light: Light
  entry: SyncLightSettings | null
  aspect: number
  colors: string[] | null
  driven: boolean
  locked: boolean
  onToggle: (on: boolean) => void
  onChange: (entry: SyncLightSettings) => void
}) {
  const segments = segmentCount(light)
  const layout = LAYOUTS.find((item) => item.value === entry?.layout) ?? LAYOUTS[0]
  const showDepth = entry ? entry.layout === "frame" || (entry.layout === "columns" && entry.edge !== "full") : false
  const subtitle = [light.room, countLabel(segments, "segment")].filter(Boolean).join(", ")
  const switchId = React.useId()

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-hairline bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <label htmlFor={switchId} className="truncate text-[15px] font-semibold text-foreground">
            {light.name}
          </label>
          <span className="text-[13px] text-text-3">
            {subtitle}
            {driven ? ", following the screen now" : ""}
          </span>
        </div>
        <Switch
          id={switchId}
          checked={entry !== null}
          disabled={locked}
          onCheckedChange={onToggle}
          aria-describedby={locked ? `${switchId}-locked` : undefined}
        />
      </div>
      {locked ? (
        <p id={`${switchId}-locked`} className="-mt-2 text-[12px] text-text-3">
          At least one light takes part. Stop screen sync to turn every light back to normal.
        </p>
      ) : null}
      {entry ? (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-1.5 text-text-3">
            <LayoutPreview entry={entry} segments={segments} aspect={aspect} colors={colors} className="mx-auto max-w-56" />
            <span className="text-center text-[12px]">
              {colors ? "Live colors on the screen" : "Where each segment looks"}
            </span>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-medium text-text-2">Layout</span>
              <div className="flex flex-wrap gap-2">
                {LAYOUTS.map((item) => (
                  <ChoiceChip
                    key={item.value}
                    selected={entry.layout === item.value}
                    onClick={() => onChange({ ...entry, layout: item.value })}
                    className="[&_svg]:size-4"
                  >
                    {item.icon}
                    {item.label}
                  </ChoiceChip>
                ))}
              </div>
              <p className="text-[12px] text-text-3">{layout.hint}</p>
            </div>
            {entry.layout === "columns" ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-medium text-text-2">Part of the screen</span>
                <div className="flex flex-wrap gap-2">
                  {EDGES.map((item) => (
                    <ChoiceChip
                      key={item.value}
                      selected={entry.edge === item.value}
                      onClick={() => onChange({ ...entry, edge: item.value })}
                    >
                      {item.label}
                    </ChoiceChip>
                  ))}
                </div>
              </div>
            ) : null}
            {entry.layout === "frame" ? (
              <FrameCounts
                light={light}
                counts={frameCounts(entry, light, aspect)}
                aspect={aspect}
                onChange={(frame) => onChange({ ...entry, frame })}
              />
            ) : null}
            {showDepth ? (
              <SettingSlider
                label={entry.layout === "frame" ? "Edge depth" : "Band height"}
                value={entry.depth}
                min={DEPTH_RANGE.min}
                max={DEPTH_RANGE.max}
                step={DEPTH_RANGE.step}
                format={(value) =>
                  entry.layout === "frame" ? `${percent(value)} of the short side` : `${percent(value)} of the height`
                }
                onChange={(depth) => onChange({ ...entry, depth })}
              />
            ) : null}
            {entry.layout !== "average" ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <label htmlFor={`${switchId}-reverse`} className="text-[14px] font-medium text-foreground">
                    {entry.layout === "frame" ? "Go round the other way" : "Start from the right"}
                  </label>
                  <span className="text-[12px] text-text-3">
                    For a strip whose first segment sits on the right instead of the left.
                  </span>
                </div>
                <Switch
                  id={`${switchId}-reverse`}
                  checked={entry.reverse}
                  onCheckedChange={(reverse) => onChange({ ...entry, reverse })}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-text-3">Not taking part. Turn it on to let it follow the screen.</p>
      )}
    </article>
  )
}
