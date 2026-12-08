"use client"

import { ChoiceChip } from "@/components/shell/primitives"
import { useLights } from "@/lib/store"

export function TargetPicker({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const { lights } = useLights()
  const toggle = (id: number) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id].sort((a, b) => a - b))
  const missing = value.filter((id) => !lights.some((light) => light.id === id))
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Lights" className="flex flex-wrap gap-2">
        <ChoiceChip selected={value.length === 0} onClick={() => onChange([])}>
          All lights
        </ChoiceChip>
        {lights.map((light) => (
          <ChoiceChip key={light.id} selected={value.includes(light.id)} onClick={() => toggle(light.id)}>
            {light.name}
            {light.hidden ? <span className="text-[12px] opacity-70">hidden</span> : null}
          </ChoiceChip>
        ))}
        {missing.map((id) => (
          <ChoiceChip key={id} selected onClick={() => toggle(id)}>
            Removed light {id}
          </ChoiceChip>
        ))}
      </div>
      <p className="text-[12px] text-text-3">
        {value.length === 0 ? "Every light that is not hidden." : "Only the chosen lights."}
      </p>
    </div>
  )
}
