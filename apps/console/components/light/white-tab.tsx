"use client"

import { KelvinSlider } from "@/components/controls/kelvin-slider"
import { ChoiceChip, Panel } from "@/components/shell/primitives"
import { kelvinToHex } from "@/lib/color"
import { formatKelvin, whiteName } from "@/lib/format"
import { act } from "@/lib/store"
import type { Light } from "@/lib/types"

export const KELVIN_PRESETS = [
  { kelvin: 2700, label: "Warm" },
  { kelvin: 4000, label: "Neutral" },
  { kelvin: 5500, label: "Daylight" },
  { kelvin: 6500, label: "Cool" },
]

export function WhiteTab({ light }: { light: Light }) {
  const min = light.capabilities.kelvin_min || 2000
  const max = light.capabilities.kelvin_max || 9000
  const active = light.state.on && light.state.mode === "white"
  const kelvin = light.state.kelvin ?? 4000
  const send = (value: number) => void act(light.id, { kind: "white", kelvin: value })
  const presets = KELVIN_PRESETS.filter((preset) => preset.kelvin >= min && preset.kelvin <= max)

  return (
    <Panel title="White light" description={`From ${formatKelvin(min)} warm to ${formatKelvin(max)} cool.`}>
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="size-14 shrink-0 rounded-2xl border border-black/10 dark:border-white/15"
            style={{ background: kelvinToHex(kelvin) }}
          />
          <div className="flex flex-col">
            <span className="text-[17px] font-semibold text-foreground">{whiteName(kelvin)}</span>
            <span className="text-[13px] text-text-3">
              {active
                ? `Showing ${formatKelvin(kelvin)}`
                : light.state.kelvin
                  ? `Last used ${formatKelvin(kelvin)}, tap a preset to switch`
                  : "Tap a preset or move the slider to switch"}
            </span>
          </div>
        </div>
        <KelvinSlider value={kelvin} min={min} max={max} onSend={send} />
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <ChoiceChip
              key={preset.kelvin}
              selected={active && kelvin === preset.kelvin}
              onClick={() => send(preset.kelvin)}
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
      </div>
    </Panel>
  )
}
