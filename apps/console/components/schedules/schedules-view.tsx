"use client"

import * as React from "react"
import { AlarmClockIcon, CircleAlertIcon, EllipsisIcon, PencilIcon, PlayIcon, PlusIcon, SunriseIcon, Trash2Icon, MoonIcon } from "lucide-react"
import { toast } from "sonner"

import { ActionLine } from "@/components/actions/action-line"
import { BLANK_SCHEDULE, SCHEDULE_TEMPLATES, ScheduleDialog } from "@/components/schedules/schedule-dialog"
import { ConfirmDialog } from "@/components/shell/confirm"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { EmptyState, LoadingState } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { api, errorMessage, failedResults, isUnauthorized } from "@/lib/api"
import { daysSummary, formatMoment, targetsSummary } from "@/lib/format"
import { describeFailures, schedulesResource, useLights } from "@/lib/store"
import type { Schedule, ScheduleBody } from "@/lib/types"
import { cn } from "@/lib/utils"

function bodyOf(schedule: Schedule): ScheduleBody {
  return {
    name: schedule.name,
    enabled: schedule.enabled,
    time: schedule.time,
    days: schedule.days,
    light_ids: schedule.light_ids,
    action: schedule.action,
  }
}

function replace(saved: Schedule) {
  schedulesResource.update((items) => (items ?? []).map((item) => (item.id === saved.id ? saved : item)))
}

async function setEnabled(schedule: Schedule, enabled: boolean) {
  replace({ ...schedule, enabled })
  try {
    replace(await api.updateSchedule(schedule.id, { enabled }))
  } catch (error) {
    replace(schedule)
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
  }
}

async function runNow(schedule: Schedule) {
  try {
    const { results } = await api.runSchedule(schedule.id)
    const failed = failedResults(results)
    if (failed.length > 0) toast.error(describeFailures(failed))
    else toast.success(`Ran ${schedule.name}`)
    void schedulesResource.load()
  } catch (error) {
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
  }
}

function ScheduleCard({
  schedule,
  onEdit,
  onDelete,
}: {
  schedule: Schedule
  onEdit: () => void
  onDelete: () => void
}) {
  const { lights } = useLights()
  return (
    <article className={cn("flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4", !schedule.enabled && "bg-surface/60")}>
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("font-data text-[28px] leading-none tracking-tight", schedule.enabled ? "text-foreground" : "text-text-3")}>
            {schedule.time}
          </span>
          <h3 className="truncate pt-1 text-[15px] font-semibold text-foreground">{schedule.name}</h3>
          <p className="truncate text-[13px] text-text-3">
            {daysSummary(schedule.days)}, {targetsSummary(schedule.light_ids, lights)}
          </p>
        </div>
        <Switch
          aria-label={`${schedule.name} turned on`}
          checked={schedule.enabled}
          onCheckedChange={(checked) => void setEnabled(schedule, checked)}
        />
      </div>
      <ActionLine action={schedule.action} className="text-[14px] text-foreground" />
      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
        <div className="flex min-w-0 flex-col text-[12px] text-text-3">
          <span className="truncate">
            {schedule.enabled && schedule.next_run_at ? `Next run ${formatMoment(schedule.next_run_at).toLowerCase()}` : "Not planned"}
          </span>
          {schedule.last_fired_at ? <span className="truncate">Last run {formatMoment(schedule.last_fired_at).toLowerCase()}</span> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => void runNow(schedule)}>
            <PlayIcon className="size-3.5 fill-current" />
            Run now
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More for ${schedule.name}`}>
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

const TEMPLATE_ICONS: Record<string, React.ReactNode> = {
  sunrise: <SunriseIcon />,
  night: <MoonIcon />,
}

export function SchedulesView() {
  const { data: schedules, error } = schedulesResource.use()
  const [editing, setEditing] = React.useState<{ schedule: Schedule | null; initial: ScheduleBody } | null>(null)
  const [deleting, setDeleting] = React.useState<Schedule | null>(null)

  return (
    <>
      <PageHeader
        title="Schedules"
        subtitle="Actions that run at a set time"
        actions={
          <Button size="sm" onClick={() => setEditing({ schedule: null, initial: BLANK_SCHEDULE })}>
            <PlusIcon />
            <span className="hidden sm:inline">New schedule</span>
            <span className="sm:hidden">New</span>
          </Button>
        }
      />
      <PageBody className="flex flex-col gap-6">
        {!schedules ? (
          error ? (
            <EmptyState icon={<CircleAlertIcon />} title="Could not load the schedules">
              <span>{error}</span>
              <Button variant="outline" onClick={() => void schedulesResource.load()}>
                Try again
              </Button>
            </EmptyState>
          ) : (
            <LoadingState label="Loading schedules" />
          )
        ) : schedules.length === 0 ? (
          <EmptyState icon={<AlarmClockIcon />} title="No schedules yet">
            <span>Wake up to a sunrise, or turn everything off at night. Start from a template below.</span>
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {schedules.map((schedule) => (
              <ScheduleCard
                key={schedule.id}
                schedule={schedule}
                onEdit={() => setEditing({ schedule, initial: bodyOf(schedule) })}
                onDelete={() => setDeleting(schedule)}
              />
            ))}
          </div>
        )}
        <section aria-label="Templates" className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-semibold text-foreground">Templates</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SCHEDULE_TEMPLATES.map((template) => (
              <button
                key={template.key}
                type="button"
                onClick={() => setEditing({ schedule: null, initial: template.body })}
                className="flex items-center gap-3 rounded-2xl border border-dashed border-input p-4 text-left transition-colors hover:border-hairline-strong hover:bg-surface"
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
      <ScheduleDialog key={editing ? (editing.schedule?.id ?? editing.initial.name) : "closed"} editing={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? "schedule"}?`}
        description="It stops running. This cannot be undone."
        confirm="Delete"
        onConfirm={async () => {
          if (!deleting) return true
          try {
            await api.deleteSchedule(deleting.id)
            schedulesResource.update((items) => (items ?? []).filter((item) => item.id !== deleting.id))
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
