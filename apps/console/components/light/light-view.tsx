"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  BlendIcon,
  BookmarkPlusIcon,
  LightbulbOffIcon,
  MonitorIcon,
  MusicIcon,
  PaletteIcon,
  RainbowIcon,
  SettingsIcon,
  SunIcon,
  WandSparklesIcon,
  WifiOffIcon,
} from "lucide-react"

import { BrightnessSlider } from "@/components/controls/level-slider"
import { ColorTab } from "@/components/light/color-tab"
import { EffectsTab } from "@/components/light/effects-tab"
import { MusicTab } from "@/components/light/music-tab"
import { SaveLookDialog } from "@/components/light/save-look-dialog"
import { ScenesTab } from "@/components/light/scenes-tab"
import { SegmentsTab } from "@/components/light/segments-tab"
import { LightSettingsTab } from "@/components/light/settings-tab"
import { WhiteTab } from "@/components/light/white-tab"
import { LightStrip } from "@/components/lights/light-strip"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { EmptyState, LoadingState } from "@/components/shell/primitives"
import { StopSyncButton } from "@/components/sync/stop-sync"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cssGradient } from "@/lib/color"
import { accentFill, modeLabel } from "@/lib/format"
import { act, effectsResource, musicModesResource, useLights } from "@/lib/store"
import { useSyncColors } from "@/lib/sync"
import type { Light } from "@/lib/types"

type TabKey = "color" | "white" | "segments" | "effects" | "scenes" | "music" | "settings"

function initialTab(light: Light): TabKey {
  switch (light.state.mode) {
    case "white":
      return "white"
    case "segments":
      return light.segments > 0 ? "segments" : "color"
    case "effect":
      return "effects"
    case "scene":
      return light.capabilities.scenes ? "scenes" : "color"
    case "music":
      return light.capabilities.music ? "music" : "color"
    default:
      return "color"
  }
}

function Hero({ light }: { light: Light }) {
  const { data: effects } = effectsResource.use()
  const { data: modes } = musicModesResource.use()
  const reachable = light.online || Boolean(light.address)
  return (
    <section aria-label="Current state" className="flex flex-col gap-4 rounded-2xl border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-[13px] text-text-3">Now</span>
          <span className="truncate text-[17px] font-semibold text-foreground">{modeLabel(light, effects, modes)}</span>
        </div>
        <Switch
          aria-label="Power"
          checked={light.online && light.state.on}
          disabled={!reachable}
          onCheckedChange={(checked) => void act(light.id, { kind: "power", on: checked })}
        />
      </div>
      <LightStrip light={light} className="h-4" />
      {light.online && light.state.on && light.state.mode === "sync" ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-surface-2 px-3 py-2">
          <span className="flex min-w-0 items-center gap-2 text-[13px] text-text-2">
            <MonitorIcon className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0">
              Following the screen.{" "}
              <Link href="/sync/" className="font-medium text-foreground underline-offset-4 hover:underline">
                Sync settings
              </Link>
            </span>
          </span>
          <StopSyncButton size="sm" />
        </div>
      ) : null}
      <BrightnessSlider
        value={light.state.brightness}
        disabled={!reachable}
        onSend={(value) => void act(light.id, { kind: "brightness", value })}
      />
      {!light.online ? (
        <p className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-text-2">
          <WifiOffIcon className="size-4 shrink-0" aria-hidden />
          {light.address
            ? "The light is not answering. Commands are sent, but it may not react."
            : "The light has no network address yet. Scan again from Settings."}
        </p>
      ) : null}
    </section>
  )
}

function LightDetail({ light }: { light: Light }) {
  const [tab, setTab] = React.useState<TabKey>(() => initialTab(light))
  const [saving, setSaving] = React.useState(false)
  const caps = light.capabilities
  const tabs: { key: TabKey; label: string; icon: React.ReactNode; show: boolean }[] = [
    { key: "color", label: "Color", icon: <PaletteIcon />, show: caps.color },
    { key: "white", label: "White", icon: <SunIcon />, show: true },
    { key: "segments", label: "Segments", icon: <BlendIcon />, show: caps.color },
    { key: "effects", label: "Effects", icon: <WandSparklesIcon />, show: caps.color },
    { key: "scenes", label: "Scenes", icon: <RainbowIcon />, show: caps.scenes },
    { key: "music", label: "Music", icon: <MusicIcon />, show: caps.music },
    { key: "settings", label: "Settings", icon: <SettingsIcon />, show: true },
  ]
  const listRef = React.useRef<HTMLDivElement>(null)
  const shown = tabs.filter((item) => item.show)
  const current = shown.some((item) => item.key === tab) ? tab : shown[0].key
  const subtitle = [light.room, light.model_name].filter(Boolean).join(", ")
  const syncColors = useSyncColors(light.id)
  const syncing = light.online && light.state.on && light.state.mode === "sync"
  const accent = syncing && syncColors && syncColors.length > 0 ? cssGradient(syncColors, "135deg") : accentFill(light, "135deg")

  React.useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>("[data-state=active]")
    active?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" })
  }, [current])

  return (
    <>
      <PageHeader
        title={light.name}
        subtitle={subtitle}
        back={{ href: "/", label: "Back to home" }}
        accent={accent}
        actions={
          <Button variant="outline" size="sm" onClick={() => setSaving(true)}>
            <BookmarkPlusIcon />
            <span className="hidden sm:inline">Save as look</span>
            <span className="sm:hidden">Save</span>
          </Button>
        }
      />
      <PageBody className="flex flex-col gap-4">
        <Hero light={light} />
        <Tabs value={current} onValueChange={(value) => setTab(value as TabKey)} className="gap-4">
          <TabsList ref={listRef} aria-label="Controls" className="-mx-4 px-4 md:mx-0 md:px-0">
            {shown.map((item) => (
              <TabsTrigger key={item.key} value={item.key}>
                {item.icon}
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="color">
            <ColorTab light={light} />
          </TabsContent>
          <TabsContent value="white">
            <WhiteTab light={light} />
          </TabsContent>
          <TabsContent value="segments">
            <SegmentsTab key={`${light.id}-${light.segments}`} light={light} onOpenSettings={() => setTab("settings")} />
          </TabsContent>
          <TabsContent value="effects">
            <EffectsTab light={light} />
          </TabsContent>
          <TabsContent value="scenes">
            <ScenesTab light={light} />
          </TabsContent>
          <TabsContent value="music">
            <MusicTab light={light} />
          </TabsContent>
          <TabsContent value="settings">
            <LightSettingsTab light={light} />
          </TabsContent>
        </Tabs>
      </PageBody>
      <SaveLookDialog light={light} open={saving} onOpenChange={setSaving} />
    </>
  )
}

export function LightView() {
  const params = useSearchParams()
  const raw = params.get("id")
  const id = raw && /^\d+$/.test(raw) ? Number(raw) : null
  const { lights, loaded } = useLights()
  const light = id === null ? null : (lights.find((item) => item.id === id) ?? null)

  if (!loaded) {
    return (
      <>
        <PageHeader title="Light" back={{ href: "/", label: "Back to home" }} />
        <LoadingState label="Loading light" />
      </>
    )
  }

  if (!light) {
    return (
      <>
        <PageHeader title="Light" back={{ href: "/", label: "Back to home" }} />
        <EmptyState icon={<LightbulbOffIcon />} title="This light is not here">
          <span>It may have been removed. Go back to see the lights you have.</span>
          <Button variant="outline" asChild>
            <Link href="/">Back to home</Link>
          </Button>
        </EmptyState>
      </>
    )
  }

  return <LightDetail key={light.id} light={light} />
}
