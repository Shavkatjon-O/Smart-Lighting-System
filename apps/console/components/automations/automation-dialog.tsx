"use client"

import * as React from "react"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { ActionBuilder, actionProblem, cleanAction, defaultAction } from "@/components/actions/action-builder"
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
import { formatSeconds } from "@/lib/format"
import { automationsResource } from "@/lib/store"
import type { Action, Automation, AutomationBody } from "@/lib/types"

const VARIANT = /^[a-z0-9][a-z0-9_-]{0,31}$/
const RESTORE_CHOICES = [60, 300, 900, 1800, 3600]

interface VariantRow {
  id: number
  name: string
  action: Action
}

function rowsOf(variants: Record<string, Action>): VariantRow[] {
  return Object.entries(variants).map(([name, action], index) => ({ id: index + 1, name, action }))
}

function AutomationForm({
  automation,
  initial,
  onDone,
}: {
  automation: Automation | null
  initial: AutomationBody
  onDone: (saved: Automation) => void
}) {
  const [name, setName] = React.useState(initial.name)
  const [enabled, setEnabled] = React.useState(initial.enabled)
  const [lightIds, setLightIds] = React.useState(initial.light_ids)
  const [action, setAction] = React.useState<Action>(initial.action)
  const [rows, setRows] = React.useState<VariantRow[]>(() => rowsOf(initial.variants))
  const [restore, setRestore] = React.useState<number | null>(initial.restore_after)
  const [busy, setBusy] = React.useState(false)

  const updateRow = (id: number, patch: Partial<VariantRow>) =>
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const names = rows.map((row) => row.name.trim())
    let problem: string | null = null
    if (!name.trim()) problem = "Give the automation a name"
    else if (names.some((item) => !VARIANT.test(item)))
      problem = "Variant names use lowercase letters, digits, - or _, such as success"
    else if (new Set(names).size !== names.length) problem = "Each variant needs its own name"
    else if (restore !== null && (restore < 1 || restore > 86400)) problem = "Restore after 1 to 86400 seconds"
    else problem = actionProblem(action) ?? rows.map((row) => actionProblem(row.action)).find(Boolean) ?? null
    if (problem) {
      toast.error(problem)
      return
    }
    const body: AutomationBody = {
      name: name.trim(),
      enabled,
      light_ids: lightIds,
      action: cleanAction(action),
      variants: Object.fromEntries(rows.map((row) => [row.name.trim(), cleanAction(row.action)])),
      restore_after: restore,
    }
    setBusy(true)
    try {
      const saved = automation ? await api.updateAutomation(automation.id, body) : await api.createAutomation(body)
      automationsResource.update((items) => {
        const list = items ?? []
        return list.some((item) => item.id === saved.id)
          ? list.map((item) => (item.id === saved.id ? saved : item))
          : [...list, saved]
      })
      onDone(saved)
    } catch (error) {
      setBusy(false)
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogBody className="flex flex-col gap-6">
        <Field label="Name" htmlFor="automation-name">
          <Input
            id="automation-name"
            value={name}
            maxLength={80}
            placeholder="Doorbell"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text-2">Lights</span>
          <TargetPicker value={lightIds} onChange={setLightIds} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text-2">What happens on a call</span>
          <ActionBuilder value={action} onChange={setAction} />
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[13px] font-medium text-text-2">Variants</span>
            <span className="text-[12px] text-text-3">
              A caller picks one by name, for example success or failure. Without a name the action above runs.
            </span>
          </div>
          {rows.map((row) => (
            <div key={row.id} className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-3">
              <div className="flex items-center gap-2">
                <Input
                  aria-label="Variant name"
                  value={row.name}
                  maxLength={32}
                  placeholder="success"
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(event) => updateRow(row.id, { name: event.target.value.toLowerCase() })}
                  className="font-data"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove variant ${row.name}`}
                  onClick={() => setRows((previous) => previous.filter((item) => item.id !== row.id))}
                >
                  <Trash2Icon />
                </Button>
              </div>
              <ActionBuilder value={row.action} onChange={(next) => updateRow(row.id, { action: next })} />
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() =>
              setRows((previous) => [
                ...previous,
                {
                  id: Math.max(0, ...previous.map((row) => row.id)) + 1,
                  name: previous.some((row) => row.name === "success") ? "failure" : "success",
                  action: defaultAction("flash"),
                },
              ])
            }
          >
            <PlusIcon />
            Add variant
          </Button>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <label htmlFor="automation-restore" className="text-[14px] font-medium text-foreground">
                Go back afterwards
              </label>
              <span className="text-[12px] text-text-3">Return each light to what it showed before. Flashes always go back.</span>
            </div>
            <Switch
              id="automation-restore"
              checked={restore !== null}
              onCheckedChange={(checked) => setRestore(checked ? 3600 : null)}
            />
          </div>
          {restore !== null ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                {RESTORE_CHOICES.map((seconds) => (
                  <ChoiceChip key={seconds} selected={restore === seconds} onClick={() => setRestore(seconds)}>
                    {formatSeconds(seconds)}
                  </ChoiceChip>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  aria-label="Seconds before going back"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={86400}
                  value={restore}
                  onChange={(event) => setRestore(Math.max(1, Math.min(86400, Number(event.target.value) || 1)))}
                  className="w-32 font-data"
                />
                <span className="text-[13px] text-text-3">seconds</span>
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="automation-enabled" className="text-[14px] font-medium text-foreground">
            Turned on
          </label>
          <Switch id="automation-enabled" checked={enabled} onCheckedChange={setEnabled} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={busy}>
          {busy ? <Spinner className="text-primary-foreground" /> : null}
          {automation ? "Save" : "Create automation"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AutomationDialog({
  editing,
  onClose,
  onSaved,
}: {
  editing: { automation: Automation | null; initial: AutomationBody } | null
  onClose: () => void
  onSaved: (saved: Automation, created: boolean) => void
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
          <DialogTitle>{editing?.automation ? "Change automation" : "New automation"}</DialogTitle>
          <DialogDescription>Other systems call a secret address to run an action on the lights.</DialogDescription>
        </DialogHeader>
        {editing ? (
          <AutomationForm
            automation={editing.automation}
            initial={editing.initial}
            onDone={(saved) => onSaved(saved, editing.automation === null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
