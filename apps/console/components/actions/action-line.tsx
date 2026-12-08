"use client"

import { ActionSwatch } from "@/components/looks/look-swatch"
import { actionSummary } from "@/lib/format"
import { effectsResource, looksResource, musicModesResource } from "@/lib/store"
import type { Action } from "@/lib/types"
import { cn } from "@/lib/utils"

export function useActionSummary() {
  const { data: effects } = effectsResource.use()
  const { data: looks } = looksResource.use()
  const { data: modes } = musicModesResource.use()
  return (action: Action) => actionSummary(action, { effects, looks, modes })
}

export function ActionLine({ action, className }: { action: Action; className?: string }) {
  const summarize = useActionSummary()
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <ActionSwatch action={action} className="size-5" />
      <span className="truncate">{summarize(action)}</span>
    </span>
  )
}
