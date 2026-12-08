"use client"

import * as React from "react"
import { toast } from "sonner"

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
import { modeLabel } from "@/lib/format"
import { effectsResource, looksResource, musicModesResource } from "@/lib/store"
import type { Light } from "@/lib/types"

function SaveLookForm({ light, onDone }: { light: Light; onDone: () => void }) {
  const { data: effects } = effectsResource.use()
  const { data: modes } = musicModesResource.use()
  const [name, setName] = React.useState(() => modeLabel(light, effects, modes))
  const [busy, setBusy] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const look = await api.captureLook(name.trim(), light.id)
      looksResource.update((looks) => [...(looks ?? []), look])
      toast.success(`Saved ${look.name}`)
      onDone()
    } catch (error) {
      setBusy(false)
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogBody>
        <Field label="Name" htmlFor="look-name">
          <Input id="look-name" value={name} maxLength={80} autoFocus onChange={(event) => setName(event.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !name.trim()}>
          {busy ? <Spinner className="text-primary-foreground" /> : null}
          Save look
        </Button>
      </DialogFooter>
    </form>
  )
}

export function SaveLookDialog({
  light,
  open,
  onOpenChange,
}: {
  light: Light
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save as look</DialogTitle>
          <DialogDescription>Keep what {light.name} shows now, to bring it back on any light in one tap.</DialogDescription>
        </DialogHeader>
        {open ? <SaveLookForm light={light} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}
