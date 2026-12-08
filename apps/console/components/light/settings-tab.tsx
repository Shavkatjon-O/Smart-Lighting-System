"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MinusIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { Field, Panel, Spinner } from "@/components/shell/primitives"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { formatKelvin, formatMoment } from "@/lib/format"
import { removeLight, upsertLight } from "@/lib/store"
import type { Light, LightUpdate } from "@/lib/types"

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-hairline py-2.5 last:border-b-0">
      <dt className="shrink-0 text-[13px] text-text-3">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] break-all text-foreground">{children}</dd>
    </div>
  )
}

function capabilityList(light: Light): string {
  const caps = light.capabilities
  const items: string[] = []
  if (caps.color) items.push("Color")
  items.push(`White ${formatKelvin(caps.kelvin_min)} to ${formatKelvin(caps.kelvin_max)}`)
  if (caps.realtime) items.push("Real-time effects")
  if (caps.scenes) items.push("Scenes")
  if (caps.music) items.push("Music")
  if (caps.gradient) items.push("Gradient")
  return items.join(", ")
}

export function LightSettingsTab({ light }: { light: Light }) {
  const router = useRouter()
  const [name, setName] = React.useState(light.name)
  const [room, setRoom] = React.useState(light.room ?? "")
  const [segments, setSegments] = React.useState(light.segments)
  const [hidden, setHidden] = React.useState(light.hidden)
  const [saving, setSaving] = React.useState(false)
  const [refreshing, setRefreshing] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const [removing, setRemoving] = React.useState(false)

  const changes: LightUpdate = {}
  if (name.trim() && name.trim() !== light.name) changes.name = name.trim()
  if ((room.trim() || null) !== (light.room || null)) changes.room = room.trim() || null
  if (segments !== light.segments) changes.segments = segments
  if (hidden !== light.hidden) changes.hidden = hidden
  const dirty = Object.keys(changes).length > 0

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      toast.error("Give the light a name")
      return
    }
    if (!dirty) return
    setSaving(true)
    try {
      upsertLight(await api.updateLight(light.id, changes))
      toast.success("Saved")
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const refresh = async () => {
    setRefreshing(true)
    try {
      const result = await api.refreshLight(light.id)
      upsertLight(result)
      if (result.online) toast.success("The light answered")
      else toast.error("The light did not answer")
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    } finally {
      setRefreshing(false)
    }
  }

  const remove = async () => {
    setRemoving(true)
    try {
      await api.deleteLight(light.id)
      setConfirming(false)
      router.push("/")
      removeLight(light.id)
      toast.success(`${light.name} removed`)
    } catch (error) {
      setRemoving(false)
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    }
  }

  const versions = Object.entries(light.versions)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Light">
        <form onSubmit={save} className="flex flex-col gap-5">
          <Field label="Name" htmlFor="light-name">
            <Input id="light-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Room" htmlFor="light-room" hint="Shown on the home screen next to the name.">
            <Input
              id="light-room"
              value={room}
              maxLength={80}
              placeholder="Living room"
              onChange={(event) => setRoom(event.target.value)}
            />
          </Field>
          <Field
            label="Segments"
            hint={`Count the color zones of the strip. The model supports up to 15. Set 0 to control it as one color.`}
          >
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="One segment less"
                disabled={segments <= 0}
                onClick={() => setSegments((value) => Math.max(0, value - 1))}
              >
                <MinusIcon />
              </Button>
              <Slider
                aria-label="Segments"
                min={0}
                max={15}
                step={1}
                value={[segments]}
                onValueChange={([value]) => setSegments(value)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="One segment more"
                disabled={segments >= 15}
                onClick={() => setSegments((value) => Math.min(15, value + 1))}
              >
                <PlusIcon />
              </Button>
              <span className="w-6 text-right font-data text-[14px] text-foreground">{segments}</span>
            </div>
          </Field>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <label htmlFor="light-hidden" className="text-[14px] font-medium text-foreground">
                Hide from home
              </label>
              <span className="text-[12px] text-text-3">Hidden lights are skipped when you control all lights.</span>
            </div>
            <Switch id="light-hidden" checked={hidden} onCheckedChange={setHidden} />
          </div>
          <Button type="submit" disabled={!dirty || saving} className="self-stretch sm:self-start">
            {saving ? <Spinner className="text-primary-foreground" /> : null}
            Save changes
          </Button>
        </form>
      </Panel>
      <div className="flex flex-col gap-4">
        <Panel
          title="Device"
          actions={
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={refreshing}>
              {refreshing ? <Spinner /> : <RefreshCwIcon />}
              Refresh
            </Button>
          }
        >
          <dl className="flex flex-col">
            <Row label="Model">
              {light.model_name} ({light.model})
            </Row>
            <Row label="Device id">
              <span className="font-data">{light.device_id}</span>
            </Row>
            <Row label="Network address">
              <span className="font-data">{light.address ?? "Unknown"}</span>
            </Row>
            <Row label="Status">{light.online ? "Online" : "Offline"}</Row>
            <Row label="Last seen">{formatMoment(light.last_seen_at)}</Row>
            <Row label="Supports">{capabilityList(light)}</Row>
            {versions.map(([key, value]) => (
              <Row key={key} label={`Version ${key.replace(/_/g, " ")}`}>
                <span className="font-data">{value}</span>
              </Row>
            ))}
          </dl>
        </Panel>
        <Panel title="Remove light" description="The light stays on the network and comes back with the next scan.">
          <Button variant="outline" className="text-danger" onClick={() => setConfirming(true)}>
            <Trash2Icon />
            Remove {light.name}
          </Button>
        </Panel>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {light.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its name, room and segment count are forgotten. Schedules and automations that target it skip it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="outline">Cancel</Button>
            </AlertDialogCancel>
            <Button variant="destructive" onClick={() => void remove()} disabled={removing}>
              {removing ? <Spinner className="text-destructive-foreground" /> : null}
              Remove
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
