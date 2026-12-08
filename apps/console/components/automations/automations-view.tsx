"use client"

import * as React from "react"
import {
  BellRingIcon,
  CalendarClockIcon,
  CircleAlertIcon,
  EllipsisIcon,
  GitBranchIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WebhookIcon,
} from "lucide-react"
import { toast } from "sonner"

import { ActionLine } from "@/components/actions/action-line"
import { AutomationDetail } from "@/components/automations/automation-detail"
import { AutomationDialog } from "@/components/automations/automation-dialog"
import { AUTOMATION_TEMPLATES, BLANK_AUTOMATION } from "@/components/automations/templates"
import { ConfirmDialog } from "@/components/shell/confirm"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { EmptyState, LoadingState } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { countLabel, formatAgo, formatSeconds, targetsSummary } from "@/lib/format"
import { useNowSeconds } from "@/lib/hooks"
import { automationsResource, useLights } from "@/lib/store"
import type { Automation, AutomationBody } from "@/lib/types"
import { cn } from "@/lib/utils"

const TEMPLATE_ICONS: Record<string, React.ReactNode> = {
  ci: <GitBranchIcon />,
  doorbell: <BellRingIcon />,
  meeting: <CalendarClockIcon />,
}

function bodyOf(automation: Automation): AutomationBody {
  return {
    name: automation.name,
    enabled: automation.enabled,
    light_ids: automation.light_ids,
    action: automation.action,
    variants: automation.variants,
    restore_after: automation.restore_after,
  }
}

function replace(saved: Automation) {
  automationsResource.update((items) => (items ?? []).map((item) => (item.id === saved.id ? saved : item)))
}

async function setEnabled(automation: Automation, enabled: boolean) {
  replace({ ...automation, enabled })
  try {
    replace(await api.updateAutomation(automation.id, { enabled }))
  } catch (error) {
    replace(automation)
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
  }
}

function AutomationCard({
  automation,
  onOpen,
  onEdit,
  onDelete,
}: {
  automation: Automation
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { lights } = useLights()
  const now = useNowSeconds()
  const variants = Object.entries(automation.variants)
  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4",
        !automation.enabled && "bg-surface/60",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-[16px] font-semibold text-foreground">{automation.name}</h3>
          <p className="truncate text-[13px] text-text-3">
            {targetsSummary(automation.light_ids, lights)}
            {automation.restore_after ? `, goes back after ${formatSeconds(automation.restore_after)}` : ""}
          </p>
        </div>
        <Switch
          aria-label={`${automation.name} turned on`}
          checked={automation.enabled}
          onCheckedChange={(checked) => void setEnabled(automation, checked)}
        />
      </div>
      <div className="flex flex-col gap-1.5 text-[14px]">
        <ActionLine action={automation.action} />
        {variants.map(([name, action]) => (
          <div key={name} className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md bg-chip px-1.5 py-0.5 font-data text-[11px] text-text-2">{name}</span>
            <ActionLine action={action} className="text-text-2" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
        <span className="min-w-0 truncate text-[12px] text-text-3">
          {automation.trigger_count === 0
            ? "Never triggered"
            : `${countLabel(automation.trigger_count, "call")}, last ${formatAgo(automation.last_triggered_at, now * 1000).toLowerCase()}`}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="outline" size="sm" onClick={onOpen}>
            <LinkIcon />
            Address and test
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More for ${automation.name}`}>
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onEdit}>
                <PencilIcon />
                Change
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2Icon />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </article>
  )
}

export function AutomationsView() {
  const { data: automations, error } = automationsResource.use()
  const [editing, setEditing] = React.useState<{ automation: Automation | null; initial: AutomationBody } | null>(null)
  const [openId, setOpenId] = React.useState<number | null>(null)
  const [deleting, setDeleting] = React.useState<Automation | null>(null)
  const open = automations?.find((item) => item.id === openId) ?? null

  return (
    <>
      <PageHeader
        title="Automations"
        subtitle="Secret addresses that other systems call"
        actions={
          <Button size="sm" onClick={() => setEditing({ automation: null, initial: BLANK_AUTOMATION })}>
            <PlusIcon />
            <span className="hidden sm:inline">New automation</span>
            <span className="sm:hidden">New</span>
          </Button>
        }
      />
      <PageBody className="flex flex-col gap-6">
        {!automations ? (
          error ? (
            <EmptyState icon={<CircleAlertIcon />} title="Could not load the automations">
              <span>{error}</span>
              <Button variant="outline" onClick={() => void automationsResource.load()}>
                Try again
              </Button>
            </EmptyState>
          ) : (
            <LoadingState label="Loading automations" />
          )
        ) : automations.length === 0 ? (
          <EmptyState icon={<WebhookIcon />} title="No automations yet">
            <span>Let a build server, a doorbell or a calendar change the lights. Start from a template below.</span>
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {automations.map((automation) => (
              <AutomationCard
                key={automation.id}
                automation={automation}
                onOpen={() => setOpenId(automation.id)}
                onEdit={() => setEditing({ automation, initial: bodyOf(automation) })}
                onDelete={() => setDeleting(automation)}
              />
            ))}
          </div>
        )}
        <section aria-label="Templates" className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-semibold text-foreground">Templates</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {AUTOMATION_TEMPLATES.map((template) => (
              <button
                key={template.key}
                type="button"
                onClick={() => setEditing({ automation: null, initial: template.body })}
                className="flex items-center gap-3 rounded-2xl border border-dashed border-input p-4 text-left transition-colors hover:border-hairline-strong hover:bg-surface sm:flex-col sm:items-start"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2 [&_svg]:size-5">
                  {TEMPLATE_ICONS[template.key]}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px] font-semibold text-foreground">{template.title}</span>
                  <span className="text-[13px] text-text-3">{template.description}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      </PageBody>
      <AutomationDialog
        key={editing ? (editing.automation?.id ?? editing.initial.name) : "closed"}
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          setEditing(null)
          if (created) setOpenId(saved.id)
        }}
      />
      <AutomationDetail automation={open} onClose={() => setOpenId(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(value) => {
          if (!value) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? "automation"}?`}
        description="Its address stops working at once."
        confirm="Delete"
        onConfirm={async () => {
          if (!deleting) return true
          try {
            await api.deleteAutomation(deleting.id)
            automationsResource.update((items) => (items ?? []).filter((item) => item.id !== deleting.id))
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
