"use client"

import { GlobeIcon, MonitorIcon, ScreenShareIcon } from "lucide-react"

import { ShareControls } from "@/components/sync/share-controls"
import { Panel } from "@/components/shell/primitives"
import { formatAgo } from "@/lib/format"
import { useNowSeconds } from "@/lib/hooks"
import type { SyncSource } from "@/lib/types"

function SourceRow({ source, active, now }: { source: SyncSource; active: boolean; now: number }) {
  const Icon = source.kind === "agent" ? MonitorIcon : GlobeIcon
  const kind = source.kind === "agent" ? "Screen agent" : "Browser"
  const screen = source.screen ? `${source.screen.width} x ${source.screen.height} screen` : null
  const since = formatAgo(new Date(source.since * 1000).toISOString(), now * 1000)
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[14px] font-medium text-foreground">{source.name}</span>
          {active ? (
            <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
              Active
            </span>
          ) : (
            <span className="shrink-0 text-[12px] text-text-3">Standing by</span>
          )}
        </span>
        <span className="text-[13px] text-text-3">{[kind, screen, `connected ${since.toLowerCase()}`].filter(Boolean).join(", ")}</span>
        {active ? (
          <span className="font-data text-[12px] text-text-2">
            {source.width} x {source.height} picture, {source.fps.toFixed(1)} frames per second
          </span>
        ) : null}
      </div>
    </li>
  )
}

function NoSource() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[14px] text-text-2">
        Nothing is sending a picture yet. Connect one of these, and the newest one drives the lights.
      </p>
      <div className="flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
          <MonitorIcon className="size-4" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[14px] font-medium text-foreground">The screen agent on your computer</span>
          <span className="text-[13px] text-text-3">
            A small program that watches the screen with very little load and keeps working in full-screen games. The setup
            is in apps/screen-agent/README.md in the project repository.
          </span>
        </div>
      </div>
      <div className="flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
          <ScreenShareIcon className="size-4" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-[14px] font-medium text-foreground">This browser</span>
            <span className="text-[13px] text-text-3">
              Share a screen, a window or a tab from here. Nothing to install, good for a movie in another tab.
            </span>
          </div>
          <ShareControls />
        </div>
      </div>
    </div>
  )
}

export function SourcePanel({ sources, active }: { sources: SyncSource[]; active: SyncSource | null }) {
  const now = useNowSeconds()
  return (
    <Panel title="Source" description="Where the picture comes from.">
      {sources.length === 0 ? (
        <NoSource />
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y divide-hairline">
            {sources.map((source) => (
              <SourceRow key={source.id} source={source} active={source.id === active?.id} now={now} />
            ))}
          </ul>
          <div className="flex flex-col gap-2 border-t border-hairline pt-4">
            <span className="text-[13px] font-medium text-text-2">Share from this browser</span>
            <ShareControls />
          </div>
        </div>
      )}
    </Panel>
  )
}
