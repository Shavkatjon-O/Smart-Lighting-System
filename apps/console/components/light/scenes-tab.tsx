"use client"

import * as React from "react"
import Image from "next/image"
import { CircleAlertIcon, PaletteIcon, RefreshCwIcon, SearchIcon } from "lucide-react"

import { ChoiceChip, EmptyState, LoadingState, Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { act, loadScenes, useScenes } from "@/lib/store"
import type { Light, Scene } from "@/lib/types"
import { cn } from "@/lib/utils"

function SceneTile({ scene, active, onPick }: { scene: Scene; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onPick}
      className={cn(
        "flex min-w-0 flex-col items-center gap-2 rounded-2xl border bg-surface px-2 py-3 text-center transition-colors hover:border-hairline-strong active:bg-surface-2",
        active ? "border-primary ring-1 ring-primary" : "border-hairline",
      )}
    >
      <span className="flex size-12 items-center justify-center overflow-hidden rounded-xl bg-surface-2">
        {scene.icon ? (
          <Image src={scene.icon} alt="" width={48} height={48} unoptimized className="size-12 object-cover" referrerPolicy="no-referrer" />
        ) : (
          <PaletteIcon aria-hidden className="size-5 text-text-3" />
        )}
      </span>
      <span className="line-clamp-2 w-full text-[13px] leading-tight text-foreground">{scene.name}</span>
      {active ? <span className="text-[11px] font-medium text-text-2">Active</span> : null}
    </button>
  )
}

export function ScenesTab({ light }: { light: Light }) {
  const { data: scenes, error, loading } = useScenes(light.id, light.model)
  const [query, setQuery] = React.useState("")
  const [category, setCategory] = React.useState<string | null>(null)

  const categories = React.useMemo(() => {
    const list: string[] = []
    for (const scene of scenes ?? []) if (!list.includes(scene.category)) list.push(scene.category)
    return list
  }, [scenes])

  const filtered = React.useMemo(() => {
    const words = query.trim().toLowerCase()
    return (scenes ?? []).filter(
      (scene) =>
        (category === null || scene.category === category) &&
        (words === "" || scene.name.toLowerCase().includes(words) || scene.category.toLowerCase().includes(words)),
    )
  }, [scenes, query, category])

  const activeScene = light.state.on && light.state.mode === "scene" ? light.state.scene : null

  if (!scenes) {
    if (error) {
      return (
        <EmptyState icon={<CircleAlertIcon />} title="Could not load the scene catalog">
          <span>{error}</span>
          <Button variant="outline" onClick={() => void loadScenes(light.id, light.model)}>
            Try again
          </Button>
        </EmptyState>
      )
    }
    return <LoadingState label="Loading scenes" />
  }

  return (
    <div className="flex flex-col gap-4">
      {activeScene ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface px-4 py-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-[13px] text-text-3">Active scene</span>
            <span className="truncate text-[16px] font-semibold text-foreground">{activeScene.name || `Scene ${activeScene.code}`}</span>
          </div>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" />
          <Input
            type="search"
            aria-label="Search scenes"
            placeholder="Search scenes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Reload the scene catalog"
          disabled={loading}
          onClick={() => void loadScenes(light.id, light.model, true)}
        >
          {loading ? <Spinner /> : <RefreshCwIcon />}
        </Button>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        <ChoiceChip selected={category === null} onClick={() => setCategory(null)}>
          All
        </ChoiceChip>
        {categories.map((item) => (
          <ChoiceChip key={item} selected={category === item} onClick={() => setCategory(item)}>
            {item}
          </ChoiceChip>
        ))}
      </div>
      <p className="text-[13px] text-text-3">
        {filtered.length === scenes.length ? `${scenes.length} scenes` : `${filtered.length} of ${scenes.length} scenes`}
      </p>
      {filtered.length === 0 ? (
        <EmptyState icon={<SearchIcon />} title="No scenes match">
          <span>Try another word or category.</span>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {filtered.map((scene) => (
            <SceneTile
              key={scene.id}
              scene={scene}
              active={
                activeScene !== null &&
                activeScene.code === scene.code &&
                (activeScene.parameter ?? null) === (scene.parameter ?? null)
              }
              onPick={() =>
                void act(light.id, { kind: "scene", code: scene.code, name: scene.name, parameter: scene.parameter })
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
