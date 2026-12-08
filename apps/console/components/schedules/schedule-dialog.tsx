"use client"

import * as React from "react"
import { toast } from "sonner"

import { ActionBuilder, actionProblem, cleanAction } from "@/components/actions/action-builder"
import { TargetPicker } from "@/components/actions/target-picker"
import { ChoiceChip, Field, Spinner } from "@/components/shell/primitives"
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
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { DAY_NAMES, EVERY_DAY, WEEKDAYS } from "@/lib/format"
import { schedulesResource } from "@/lib/store"
import type { Schedule, ScheduleBody } from "@/lib/types"

export const SCHEDULE_TEMPLATES: { key: string; title: string; description: string; body: ScheduleBody }[] = [
  {
    key: "sunrise",
    title: "Sunrise alarm",
    description: "A 20 minute sunrise on weekdays at 06:40",
    body: {
      name: "Sunrise alarm",
      enabled: true,
      time: "06:40",
      days: WEEKDAYS,
      light_ids: [],
      action: { kind: "effect", effect: "sunrise", params: { minutes: 20 } },
    },
  },
  {
    key: "night",
    title: "Lights off at night",
    description: "Every light off at 23:30, every day",
    body: {
      name: "Lights off at night",
      enabled: true,
      time: "23:30",
      days: EVERY_DAY,
      light_ids: [],
      action: { kind: "power", on: false },
    },
  },
]

export const BLANK_SCHEDULE: ScheduleBody = {
  name: "",
  enabled: true,
  time: "07:00",
  days: EVERY_DAY,
  light_ids: [],
  action: { kind: "power", on: true },
}

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/

function ScheduleForm({
  schedule,
  initial,
  onDone,
}: {
  schedule: Schedule | null
  initial: ScheduleBody
  onDone: () => void
}) {
  const [body, setBody] = React.useState<ScheduleBody>(initial)
  const [busy, setBusy] = React.useState(false)
  const set = (patch: Partial<ScheduleBody>) => setBody((previous) => ({ ...previous, ...patch }))
  const toggleDay = (day: number) =>
    set({ days: body.days.includes(day) ? body.days.filter((item) => item !== day) : [...body.days, day].sort((a, b) => a - b) })

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = body.name.trim()
    const problem = !name
      ? "Give the schedule a name"
      : !TIME.test(body.time)
        ? "Choose a time"
        : body.days.length === 0
          ? "Choose at least one day"
          : actionProblem(body.action)
    if (problem) {
      toast.error(problem)
      return
    }
    setBusy(true)
    const payload: ScheduleBody = { ...body, name, action: cleanAction(body.action) }
    try {
      const saved = schedule ? await api.updateSchedule(schedule.id, payload) : await api.createSchedule(payload)
      schedulesResource.update((items) => {
        const list = items ?? []
        const next = list.some((item) => item.id === saved.id)
          ? list.map((item) => (item.id === saved.id ? saved : item))
          : [...list, saved]
        return next.sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id)
      })
      onDone()
    } catch (error) {
      setBusy(false)
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogBody className="flex flex-col gap-6">
        <Field label="Name" htmlFor="schedule-name">
          <Input
            id="schedule-name"
            value={body.name}
            maxLength={80}
            placeholder="Morning light"
            onChange={(event) => set({ name: event.target.value })}
          />
        </Field>
        <Field label="Time" htmlFor="schedule-time" hint="In the time zone of the lighting service.">
          <Input
            id="schedule-time"
            type="time"
            value={body.time}
            required
            onChange={(event) => set({ time: event.target.value.slice(0, 5) })}
            className="w-36 font-data"
          />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text-2">Days</span>
          <div role="group" aria-label="Days" className="flex flex-wrap gap-2">
            {DAY_NAMES.map((day, index) => (
              <ChoiceChip key={day} selected={body.days.includes(index)} onClick={() => toggleDay(index)}>
                {day}
              </ChoiceChip>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" variant="ghost" size="xs" onClick={() => set({ days: EVERY_DAY })}>
              Every day
            </Button>
            <Button type="button" variant="ghost" size="xs" onClick={() => set({ days: WEEKDAYS })}>
              Weekdays
            </Button>
            <Button type="button" variant="ghost" size="xs" onClick={() => set({ days: [5, 6] })}>
              Weekends
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text-2">Lights</span>
          <TargetPicker value={body.light_ids} onChange={(light_ids) => set({ light_ids })} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text-2">What happens</span>
          <ActionBuilder value={body.action} onChange={(action) => set({ action })} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="schedule-enabled" className="text-[14px] font-medium text-foreground">
            Turned on
          </label>
          <Switch id="schedule-enabled" checked={body.enabled} onCheckedChange={(enabled) => set({ enabled })} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Spinner className="text-primary-foreground" /> : null}
          {schedule ? "Save" : "Create schedule"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function ScheduleDialog({
  editing,
  onClose,
}: {
  editing: { schedule: Schedule | null; initial: ScheduleBody } | null
  onClose: () => void
}) {
  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing?.schedule ? "Change schedule" : "New schedule"}</DialogTitle>
          <DialogDescription>Run an action on the lights at a set time.</DialogDescription>
        </DialogHeader>
        {editing ? <ScheduleForm schedule={editing.schedule} initial={editing.initial} onDone={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}
