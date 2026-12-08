"use client"

import * as React from "react"
import { toast } from "sonner"

import { ActionBuilder, actionProblem, cleanAction, defaultAction } from "@/components/actions/action-builder"
import { Field, Spinner } from "@/components/shell/primitives"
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
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { looksResource } from "@/lib/store"
import type { Action, Look } from "@/lib/types"

export type LookDialogMode = "create" | "edit" | "rename"

function LookForm({ look, mode, onDone }: { look: Look | null; mode: LookDialogMode; onDone: () => void }) {
  const [name, setName] = React.useState(look?.name ?? "")
  const [action, setAction] = React.useState<Action>(() => look?.action ?? defaultAction("color"))
  const [busy, setBusy] = React.useState(false)
  const showAction = mode !== "rename"

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      toast.error("Give the look a name")
      return
    }
    const problem = showAction ? actionProblem(action) : null
    if (problem) {
      toast.error(problem)
      return
    }
    setBusy(true)
    try {
      if (look) {
        const saved = await api.updateLook(look.id, showAction ? { name: name.trim(), action: cleanAction(action) } : { name: name.trim() })
        looksResource.update((looks) => (looks ?? []).map((item) => (item.id === saved.id ? saved : item)))
      } else {
        const saved = await api.createLook(name.trim(), cleanAction(action))
        looksResource.update((looks) => [...(looks ?? []), saved])
      }
      onDone()
    } catch (error) {
      setBusy(false)
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogBody className="flex flex-col gap-5">
        <Field label="Name" htmlFor="look-form-name">
          <Input
            id="look-form-name"
            value={name}
            maxLength={80}
            placeholder="Movie night"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        {showAction ? <ActionBuilder value={action} onChange={setAction} allowLook={false} /> : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Spinner className="text-primary-foreground" /> : null}
          {look ? "Save" : "Create look"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function LookDialog({
  look,
  mode,
  open,
  onOpenChange,
}: {
  look: Look | null
  mode: LookDialogMode
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const title = mode === "create" ? "New look" : mode === "rename" ? "Rename look" : "Change look"
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={mode === "rename" ? undefined : "sm:max-w-xl"}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {mode === "rename" ? "Looks are listed by name on the home screen." : "Choose what the lights do when you apply this look."}
          </DialogDescription>
        </DialogHeader>
        {open ? <LookForm look={look} mode={mode} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}
