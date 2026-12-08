"use client"

import * as React from "react"
import { CircleAlertIcon, EllipsisIcon, PaletteIcon, PencilIcon, PlusIcon, SlidersHorizontalIcon, Trash2Icon, UsersRoundIcon } from "lucide-react"
import { toast } from "sonner"

import { useActionSummary } from "@/components/actions/action-line"
import { ApplyDialog } from "@/components/looks/apply-dialog"
import { LookDialog, type LookDialogMode } from "@/components/looks/look-dialog"
import { ConfirmDialog } from "@/components/shell/confirm"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { EmptyState, LoadingState } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { cssGradient } from "@/lib/color"
import { actionColors } from "@/lib/format"
import { applyLook, looksResource } from "@/lib/store"
import type { Look } from "@/lib/types"

function LookCard({
  look,
  onEdit,
  onApplySome,
  onDelete,
}: {
  look: Look
  onEdit: (mode: LookDialogMode) => void
  onApplySome: () => void
  onDelete: () => void
}) {
  const summarize = useActionSummary()
  const colors = actionColors(look.action)
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-hairline bg-surface">
      <div
        aria-hidden
        className="h-20 w-full border-b border-hairline bg-surface-2"
        style={colors.length > 0 ? { background: cssGradient(colors) } : undefined}
      />
      <div className="flex items-start gap-2 p-4 pb-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-[16px] font-semibold text-foreground">{look.name}</h3>
          <p className="truncate text-[13px] text-text-3">{summarize(look.action)}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More for ${look.name}`} className="-mr-2">
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onApplySome}>
              <UsersRoundIcon />
              Apply to chosen lights
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onEdit("rename")}>
              <PencilIcon />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onEdit("edit")}>
              <SlidersHorizontalIcon />
              Change what it does
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex gap-2 p-4 pt-2">
        <Button className="flex-1" onClick={() => void applyLook(look, [])}>
          Apply to all
        </Button>
        <Button variant="outline" className="flex-1" onClick={onApplySome}>
          Choose lights
        </Button>
      </div>
    </article>
  )
}

export function LooksView() {
  const { data: looks, error } = looksResource.use()
  const [editing, setEditing] = React.useState<{ look: Look | null; mode: LookDialogMode } | null>(null)
  const [applying, setApplying] = React.useState<Look | null>(null)
  const [deleting, setDeleting] = React.useState<Look | null>(null)

  const newButton = (
    <Button size="sm" onClick={() => setEditing({ look: null, mode: "create" })}>
      <PlusIcon />
      <span className="hidden sm:inline">New look</span>
      <span className="sm:hidden">New</span>
    </Button>
  )

  return (
    <>
      <PageHeader title="Looks" subtitle="Saved light settings, one tap away" actions={newButton} />
      <PageBody>
        {!looks ? (
          error ? (
            <EmptyState icon={<CircleAlertIcon />} title="Could not load the looks">
              <span>{error}</span>
              <Button variant="outline" onClick={() => void looksResource.load()}>
                Try again
              </Button>
            </EmptyState>
          ) : (
            <LoadingState label="Loading looks" />
          )
        ) : looks.length === 0 ? (
          <EmptyState icon={<PaletteIcon />} title="No looks yet">
            <span>Open a light and choose Save as look, or build one here from a color, effect or scene.</span>
            <Button onClick={() => setEditing({ look: null, mode: "create" })}>
              <PlusIcon />
              New look
            </Button>
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {looks.map((look) => (
              <LookCard
                key={look.id}
                look={look}
                onEdit={(mode) => setEditing({ look, mode })}
                onApplySome={() => setApplying(look)}
                onDelete={() => setDeleting(look)}
              />
            ))}
          </div>
        )}
      </PageBody>
      <LookDialog
        look={editing?.look ?? null}
        mode={editing?.mode ?? "create"}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ApplyDialog key={applying?.id ?? 0} look={applying} onClose={() => setApplying(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? "look"}?`}
        description="Schedules and automations that use this look stop working until you change them."
        confirm="Delete"
        onConfirm={async () => {
          if (!deleting) return true
          try {
            await api.deleteLook(deleting.id)
            looksResource.update((items) => (items ?? []).filter((item) => item.id !== deleting.id))
            return true
          } catch (err) {
            if (!isUnauthorized(err)) toast.error(errorMessage(err))
            return false
          }
        }}
      />
    </>
  )
}
