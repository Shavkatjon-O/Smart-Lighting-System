"use client"

import * as React from "react"
import { CircleAlertIcon, MicIcon, PlayIcon } from "lucide-react"

import { LiveSlider } from "@/components/controls/level-slider"
import { ChoiceChip, EmptyState, LoadingState, Panel } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { DEFAULT_MUSIC_MODE, DEFAULT_SENSITIVITY } from "@/lib/format"
import { act, musicModesResource } from "@/lib/store"
import type { Light } from "@/lib/types"

export function MusicTab({ light }: { light: Light }) {
  const { data: modes, error } = musicModesResource.use()
  const music = light.state.on && light.state.mode === "music" ? light.state.music : null
  const [mode, setMode] = React.useState(music?.mode ?? DEFAULT_MUSIC_MODE)
  const [sensitivity, setSensitivity] = React.useState(music?.sensitivity ?? DEFAULT_SENSITIVITY)
  const active = music !== null

  const start = (nextMode: number, nextSensitivity: number) =>
    void act(light.id, { kind: "music", mode: nextMode, sensitivity: nextSensitivity })

  if (!modes) {
    if (error) {
      return (
        <EmptyState icon={<CircleAlertIcon />} title="Could not load the music modes">
          <span>{error}</span>
          <Button variant="outline" onClick={() => void musicModesResource.load()}>
            Try again
          </Button>
        </EmptyState>
      )
    }
    return <LoadingState label="Loading music modes" />
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Music mode"
        description="The strip listens with its own microphone, so place it where it can hear the room. Sound from this phone is not sent."
      >
        <div className="flex flex-col gap-5">
          <div role="group" aria-label="Mode" className="flex flex-wrap gap-2">
            {modes.map((item) => (
              <ChoiceChip
                key={item.code}
                selected={(active ? music.mode : mode) === item.code}
                onClick={() => {
                  setMode(item.code)
                  start(item.code, sensitivity)
                }}
              >
                {item.name}
              </ChoiceChip>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-[13px] font-medium text-text-2">
              <MicIcon className="size-4" aria-hidden />
              Sensitivity
            </span>
            <LiveSlider
              label="Sensitivity"
              min={0}
              max={100}
              value={sensitivity}
              format={(value) => `${value}%`}
              onSend={(value) => {
                setSensitivity(value)
                if (active) start(music.mode, value)
              }}
            />
          </div>
          {active ? (
            <p className="text-[13px] text-text-3">Music mode is on. Pick another mode or change the light to stop it.</p>
          ) : (
            <Button className="self-stretch sm:self-start" onClick={() => start(mode, sensitivity)}>
              <PlayIcon className="fill-current" />
              Start music mode
            </Button>
          )}
        </div>
      </Panel>
    </div>
  )
}
