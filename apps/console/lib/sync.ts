"use client"

import { useSyncExternalStore } from "react"
import { toast } from "sonner"

import { api, errorMessage, isAbort, isUnauthorized } from "@/lib/api"
import type { SyncFrameMessage, SyncLiveMessage, SyncSettings, SyncView } from "@/lib/types"

export type SyncAction = "start" | "stop" | "save" | null

interface SyncSnapshot {
  view: SyncView | null
  error: string | null
  loading: boolean
  action: SyncAction
}

const EMPTY: SyncSnapshot = { view: null, error: null, loading: false, action: null }
const FRAME_TIMEOUT = 2500

let state: SyncSnapshot = EMPTY
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()

type Frames = Record<string, string[]>

const NO_FRAMES: Frames = {}
let frames: Frames = NO_FRAMES
let frameTimer: ReturnType<typeof setTimeout> | null = null
const frameListeners = new Set<() => void>()

function emit(next: Partial<SyncSnapshot>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

function setFrames(next: Frames) {
  frames = next
  frameListeners.forEach((listener) => listener())
}

function clearFrames() {
  if (frameTimer !== null) {
    clearTimeout(frameTimer)
    frameTimer = null
  }
  if (frames !== NO_FRAMES) setFrames(NO_FRAMES)
}

function setView(view: SyncView) {
  emit({ view, error: null, loading: false })
  if (!view.running) clearFrames()
}

export function loadSync(): Promise<void> {
  if (inflight) return inflight
  emit({ loading: true })
  inflight = api
    .sync()
    .then(setView)
    .catch((error: unknown) => {
      if (isAbort(error) || isUnauthorized(error)) emit({ loading: false })
      else emit({ loading: false, error: errorMessage(error) })
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

export function reloadSyncIfLoaded() {
  if (state.view) void loadSync()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!state.view && !state.loading && !state.error) void loadSync()
  return () => {
    listeners.delete(listener)
  }
}

export function useSync(): SyncSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  )
}

async function run(action: Exclude<SyncAction, null>, call: () => Promise<SyncView>): Promise<boolean> {
  emit({ action })
  try {
    setView(await call())
    return true
  } catch (error) {
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
    return false
  } finally {
    emit({ action: null })
  }
}

export function startSync(): Promise<boolean> {
  return run("start", api.startSync)
}

export function stopSync(): Promise<boolean> {
  return run("stop", api.stopSync)
}

export function saveSyncSettings(settings: SyncSettings): Promise<boolean> {
  return run("save", () => api.saveSync(settings))
}

export function applySyncMessage(message: SyncLiveMessage) {
  setView({
    enabled: message.enabled,
    running: message.running,
    settings: message.settings,
    source: message.source,
    sources: message.sources,
    lights: message.lights,
  })
}

export function applySyncFrame(message: SyncFrameMessage) {
  setFrames({ ...frames, ...message.colors })
  if (frameTimer !== null) clearTimeout(frameTimer)
  frameTimer = setTimeout(() => {
    frameTimer = null
    setFrames(NO_FRAMES)
  }, FRAME_TIMEOUT)
}

function subscribeFrames(listener: () => void) {
  frameListeners.add(listener)
  return () => {
    frameListeners.delete(listener)
  }
}

export function useSyncFrames(): Frames {
  return useSyncExternalStore(
    subscribeFrames,
    () => frames,
    () => NO_FRAMES,
  )
}

export function useSyncColors(lightId: number): string[] | null {
  return useSyncExternalStore(
    subscribeFrames,
    () => frames[String(lightId)] ?? null,
    () => null,
  )
}

export function resetSync() {
  clearFrames()
  state = EMPTY
  listeners.forEach((listener) => listener())
}
