"use client"

import * as React from "react"

import { TargetPicker } from "@/components/actions/target-picker"
import { Spinner } from "@/components/shell/primitives"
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
import { applyLook } from "@/lib/store"
import type { Look } from "@/lib/types"

export function ApplyDialog({ look, onClose }: { look: Look | null; onClose: () => void }) {
  const [ids, setIds] = React.useState<number[]>([])
  const [busy, setBusy] = React.useState(false)
  return (
    <Dialog
      open={look !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply {look?.name}</DialogTitle>
          <DialogDescription>Choose the lights that should show this look.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <TargetPicker value={ids} onChange={setIds} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy || !look}
            onClick={async () => {
              if (!look) return
              setBusy(true)
              const ok = await applyLook(look, ids)
              setBusy(false)
              if (ok) onClose()
            }}
          >
            {busy ? <Spinner className="text-primary-foreground" /> : null}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
