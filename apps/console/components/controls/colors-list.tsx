"use client"

import { PlusIcon, XIcon } from "lucide-react"

import { ColorField } from "@/components/controls/color-field"
import { Button } from "@/components/ui/button"
import { cssGradient } from "@/lib/color"

const NEXT_COLORS = ["#ff3c00", "#ff00a0", "#5a00ff", "#00b4ff", "#00ff80", "#ffd000", "#ffffff", "#ff0040"]

export function ColorsList({
  value,
  onChange,
  label,
  max = 8,
  min = 1,
}: {
  value: string[]
  onChange: (colors: string[]) => void
  label: string
  max?: number
  min?: number
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <div aria-hidden className="h-3 w-full rounded-full" style={{ background: cssGradient(value) }} />
      <div className="flex flex-wrap items-center gap-2">
        {value.map((color, index) => (
          <div key={index} className="flex items-center">
            <ColorField
              label={`${label} ${index + 1}`}
              value={color}
              showHex={false}
              onChange={(hex) => onChange(value.map((item, position) => (position === index ? hex : item)))}
            />
            {value.length > min ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                onClick={() => onChange(value.filter((_, position) => position !== index))}
                className="-ml-1"
              >
                <XIcon className="size-3.5" />
              </Button>
            ) : null}
          </div>
        ))}
        {value.length < max ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={`Add ${label.toLowerCase()}`}
            onClick={() => onChange([...value, NEXT_COLORS[value.length % NEXT_COLORS.length]])}
          >
            <PlusIcon />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
