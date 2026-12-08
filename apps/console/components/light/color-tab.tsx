"use client"

import * as React from "react"

import { ColorWheel } from "@/components/controls/color-wheel"
import { HexInput } from "@/components/controls/hex-input"
import { Swatches } from "@/components/controls/swatches"
import { Panel } from "@/components/shell/primitives"
import { readableOn } from "@/lib/color"
import { useThrottle } from "@/lib/hooks"
import { act } from "@/lib/store"
import type { Light } from "@/lib/types"

export function ColorTab({ light }: { light: Light }) {
  const throttle = useThrottle(150)
  const [draft, setDraft] = React.useState<string | null>(null)
  const current = draft ?? light.state.color ?? "#ffffff"
  const active = light.state.on && light.state.mode === "color"

  const send = (hex: string) => void act(light.id, { kind: "color", color: hex })

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <Panel>
        <div className="mx-auto w-full max-w-[320px] py-2">
          <ColorWheel
            value={current}
            onChange={(hex) => {
              setDraft(hex)
              throttle.run(() => send(hex))
            }}
            onCommit={(hex) => {
              throttle.flush(() => send(hex))
              setDraft(null)
            }}
          />
        </div>
      </Panel>
      <div className="flex flex-col gap-4">
        <Panel title="Quick colors">
          <Swatches value={active ? current : null} onPick={send} />
        </Panel>
        <Panel title="Exact color" description="Type a hex value such as #ff7a00.">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-black/10 text-[11px] font-medium md:size-9 dark:border-white/15"
              style={{ background: current, color: readableOn(current) }}
            />
            <HexInput value={current} onCommit={send} className="max-w-40" />
          </div>
        </Panel>
      </div>
    </div>
  )
}
