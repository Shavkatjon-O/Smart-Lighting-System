"use client"

import { ColorField } from "@/components/controls/color-field"
import { ColorsList } from "@/components/controls/colors-list"
import { Slider } from "@/components/ui/slider"
import { parameterNumber } from "@/lib/effects"
import type { EffectInfo, EffectParameter } from "@/lib/types"

function decimals(step: number | null): number {
  if (!step || step >= 1) return 0
  return Math.min(3, Math.ceil(-Math.log10(step)))
}

function formatNumber(parameter: EffectParameter, value: number): string {
  const text = value.toFixed(decimals(parameter.step))
  if (parameter.key === "minutes") return `${text} ${Number(text) === 1 ? "minute" : "minutes"}`
  return text
}

function NumberParameter({
  parameter,
  value,
  onChange,
}: {
  parameter: EffectParameter
  value: unknown
  onChange: (value: number) => void
}) {
  const number = parameterNumber(parameter, value)
  const min = parameter.minimum ?? 0
  const max = parameter.maximum ?? 100
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-text-2">{parameter.label}</span>
        <span className="font-data text-[13px] text-text-2">{formatNumber(parameter, number)}</span>
      </div>
      <Slider
        aria-label={parameter.label}
        min={min}
        max={max}
        step={parameter.step ?? 1}
        value={[Math.max(min, Math.min(max, number))]}
        onValueChange={([next]) => onChange(next)}
      />
    </div>
  )
}

export function EffectParams({
  effect,
  values,
  onChange,
}: {
  effect: EffectInfo
  values: Record<string, unknown>
  onChange: (values: Record<string, unknown>) => void
}) {
  if (effect.parameters.length === 0) {
    return <p className="text-[13px] text-text-3">This effect has no settings.</p>
  }
  const set = (key: string, value: unknown) => onChange({ ...values, [key]: value })
  return (
    <div className="flex flex-col gap-5">
      {effect.parameters.map((parameter) => {
        if (parameter.kind === "color") {
          const value = typeof values[parameter.key] === "string" ? String(values[parameter.key]) : String(parameter.default)
          return (
            <div key={parameter.key} className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-text-2">{parameter.label}</span>
              <ColorField label={parameter.label} value={value} onChange={(hex) => set(parameter.key, hex)} />
            </div>
          )
        }
        if (parameter.kind === "colors") {
          const raw = values[parameter.key]
          const list = Array.isArray(raw) ? raw.map(String) : Array.isArray(parameter.default) ? parameter.default : []
          return (
            <div key={parameter.key} className="flex flex-col gap-2">
              <span className="text-[13px] font-medium text-text-2">{parameter.label}</span>
              <ColorsList label="Color" value={list} onChange={(colors) => set(parameter.key, colors)} />
            </div>
          )
        }
        return (
          <NumberParameter
            key={parameter.key}
            parameter={parameter}
            value={values[parameter.key]}
            onChange={(value) => set(parameter.key, value)}
          />
        )
      })}
    </div>
  )
}
