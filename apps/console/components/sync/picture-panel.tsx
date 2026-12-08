"use client"

import * as React from "react"

import { SettingSlider } from "@/components/sync/setting-slider"
import { Panel } from "@/components/shell/primitives"
import { Switch } from "@/components/ui/switch"
import { FPS_RANGE, SATURATION_RANGE, SMOOTHING_RANGE } from "@/lib/sync-settings"
import type { SyncSettings } from "@/lib/types"

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = React.useId()
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-[14px] font-medium text-foreground">
          {label}
        </label>
        <span className="text-[12px] text-text-3">{hint}</span>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

export function PicturePanel({
  settings,
  onChange,
}: {
  settings: SyncSettings
  onChange: (change: Partial<SyncSettings>) => void
}) {
  const keep = settings.brightness === null
  return (
    <Panel title="Picture" description="How the colors of the screen turn into light.">
      <div className="flex flex-col gap-5">
        <SettingSlider
          label="Smoothness"
          hint="How gently the light changes. Low values follow fast cuts, high values feel calmer."
          value={settings.smoothing}
          min={SMOOTHING_RANGE.min}
          max={SMOOTHING_RANGE.max}
          step={SMOOTHING_RANGE.step}
          format={(value) => `${value} ms`}
          onChange={(smoothing) => onChange({ smoothing })}
        />
        <SettingSlider
          label="Saturation"
          hint="Above 100% the light shows richer colors than the screen."
          value={settings.saturation}
          min={SATURATION_RANGE.min}
          max={SATURATION_RANGE.max}
          step={SATURATION_RANGE.step}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(saturation) => onChange({ saturation })}
        />
        <div className="flex flex-col gap-3">
          <SwitchRow
            label="Keep each light's brightness"
            hint="Sync uses the brightness each light already has."
            checked={keep}
            onChange={(checked) => onChange({ brightness: checked ? null : 100 })}
          />
          {keep ? null : (
            <SettingSlider
              label="Brightness while syncing"
              value={settings.brightness ?? 100}
              min={1}
              max={100}
              step={1}
              format={(value) => `${value}%`}
              onChange={(brightness) => onChange({ brightness })}
            />
          )}
        </div>
        <SwitchRow
          label="Skip black bars"
          hint="Ignores the bars above and beside a movie, so the edges show the picture."
          checked={settings.black_bars}
          onChange={(black_bars) => onChange({ black_bars })}
        />
        <SettingSlider
          label="Updates per second"
          hint="How often new colors go to the lights. Lower it if a light stutters."
          value={settings.fps}
          min={FPS_RANGE.min}
          max={FPS_RANGE.max}
          step={FPS_RANGE.step}
          format={(value) => String(value)}
          onChange={(fps) => onChange({ fps })}
        />
      </div>
    </Panel>
  )
}
