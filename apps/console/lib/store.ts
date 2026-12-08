"use client"

import { useEffect, useSyncExternalStore } from "react"
import { toast } from "sonner"

import { api, errorMessage, failedResults, isAbort, isUnauthorized } from "@/lib/api"
import { resample } from "@/lib/color"
import { applySyncFrame, applySyncMessage, reloadSyncIfLoaded } from "@/lib/sync"
import type {
  Action,
  Automation,
  EffectInfo,
  Light,
  LightLiveMessage,
  LightState,
  LiveMessage,
  Look,
  MusicMode,
  Scene,
  Schedule,
} from "@/lib/types"

export type LiveStatus = "idle" | "connecting" | "open" | "closed"

interface LightsSnapshot {
  lights: Light[]
  loaded: boolean
  error: string | null
  live: LiveStatus
}

let snapshot: LightsSnapshot = { lights: [], loaded: false, error: null, live: "idle" }
const listeners = new Set<() => void>()
const sequence = new Map<number, number>()
const pending = new Map<number, number>()

function emit(next: Partial<LightsSnapshot>) {
  snapshot = { ...snapshot, ...next }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const SERVER_SNAPSHOT: LightsSnapshot = { lights: [], loaded: false, error: null, live: "idle" }

export function useLights(): LightsSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER_SNAPSHOT,
  )
}

export function useLight(id: number | null): Light | null {
  const { lights } = useLights()
  if (id === null) return null
  return lights.find((light) => light.id === id) ?? null
}

function sortLights(lights: Light[]): Light[] {
  return [...lights].sort((a, b) => a.position - b.position || a.id - b.id)
}

export function setLights(lights: Light[]) {
  emit({ lights: sortLights(lights), loaded: true, error: null })
}

export function upsertLight(light: Light) {
  const exists = snapshot.lights.some((item) => item.id === light.id)
  const lights = exists
    ? snapshot.lights.map((item) => (item.id === light.id ? light : item))
    : [...snapshot.lights, light]
  emit({ lights: sortLights(lights) })
}

export function removeLight(id: number) {
  emit({ lights: snapshot.lights.filter((light) => light.id !== id) })
}

function patchLight(id: number, patch: (light: Light) => Light) {
  emit({ lights: snapshot.lights.map((light) => (light.id === id ? patch(light) : light)) })
}

export async function loadLights(signal?: AbortSignal) {
  try {
    const lights = await api.lights(signal)
    setLights(lights)
  } catch (error) {
    if (isAbort(error) || isUnauthorized(error)) return
    emit({ loaded: true, error: errorMessage(error) })
  }
}

function predict(light: Light, action: Action): LightState {
  const state = { ...light.state }
  const brightness = "brightness" in action && typeof action.brightness === "number" ? action.brightness : null
  const clear = { color: null, kelvin: null, segments: null, effect: null, scene: null, music: null, sync: null }
  switch (action.kind) {
    case "power":
      return { ...state, on: action.on }
    case "brightness":
      return { ...state, on: true, brightness: action.value }
    case "color":
      return { ...state, ...clear, on: true, mode: "color", color: action.color, brightness: brightness ?? state.brightness }
    case "white":
      return { ...state, ...clear, on: true, mode: "white", kelvin: action.kelvin, brightness: brightness ?? state.brightness }
    case "segments":
      return {
        ...state,
        ...clear,
        on: true,
        mode: "segments",
        segments: light.segments > 0 ? resample(action.colors, light.segments) : action.colors,
        brightness: brightness ?? state.brightness,
      }
    case "effect":
      return {
        ...state,
        ...clear,
        on: true,
        mode: "effect",
        effect: { name: action.effect, params: action.params, started: Date.now() / 1000 },
        brightness: brightness ?? state.brightness,
      }
    case "scene":
      return {
        ...state,
        ...clear,
        on: true,
        mode: "scene",
        scene: { code: action.code, name: action.name, parameter: action.parameter ?? null },
        brightness: brightness ?? state.brightness,
      }
    case "music":
      return {
        ...state,
        ...clear,
        on: true,
        mode: "music",
        music: { mode: action.mode, sensitivity: action.sensitivity },
      }
    default:
      return state
  }
}

function begin(id: number): number {
  const next = (sequence.get(id) ?? 0) + 1
  sequence.set(id, next)
  pending.set(id, (pending.get(id) ?? 0) + 1)
  return next
}

function finish(id: number) {
  const count = (pending.get(id) ?? 1) - 1
  if (count <= 0) pending.delete(id)
  else pending.set(id, count)
}

export async function act(id: number, action: Action): Promise<boolean> {
  const light = snapshot.lights.find((item) => item.id === id)
  if (light) patchLight(id, (item) => ({ ...item, state: predict(item, action) }))
  const seq = begin(id)
  try {
    const result = await api.act(id, action)
    finish(id)
    if (sequence.get(id) === seq) upsertLight(result)
    return true
  } catch (error) {
    finish(id)
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
    if (sequence.get(id) === seq) {
      try {
        upsertLight(await api.light(id))
      } catch {}
    }
    return false
  }
}

export async function stopLight(id: number): Promise<boolean> {
  const seq = begin(id)
  try {
    const result = await api.stop(id)
    finish(id)
    if (sequence.get(id) === seq) upsertLight(result)
    return true
  } catch (error) {
    finish(id)
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
    return false
  }
}

export function targetIds(lightIds: number[]): number[] {
  if (lightIds.length > 0) return lightIds
  return snapshot.lights.filter((light) => !light.hidden).map((light) => light.id)
}

export async function actGroup(lightIds: number[], action: Action): Promise<boolean> {
  const ids = targetIds(lightIds)
  for (const id of ids) patchLight(id, (item) => ({ ...item, state: predict(item, action) }))
  try {
    const { results } = await api.actGroup(lightIds, action)
    const failed = failedResults(results)
    if (failed.length > 0) toast.error(describeFailures(failed))
    return failed.length === 0
  } catch (error) {
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
    void loadLights()
    return false
  }
}

export async function applyLook(look: Look, lightIds: number[]): Promise<boolean> {
  const ids = targetIds(lightIds)
  for (const id of ids) patchLight(id, (item) => ({ ...item, state: predict(item, look.action) }))
  try {
    const { results } = await api.applyLook(look.id, lightIds)
    const failed = failedResults(results)
    if (failed.length > 0) toast.error(describeFailures(failed))
    return failed.length === 0
  } catch (error) {
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
    void loadLights()
    return false
  }
}

export function describeFailures(failed: string[]): string {
  const names = failed.map((entry) => {
    const [id, ...rest] = entry.split(": ")
    const light = snapshot.lights.find((item) => String(item.id) === id)
    return `${light?.name ?? `Light ${id}`} ${rest.join(": ")}`
  })
  return names.length === 1 ? names[0] : `${names.length} lights failed: ${names.join("; ")}`
}

let socket: WebSocket | null = null
let attempt = 0
let retryTimer: number | null = null
let wanted = false
let unauthorizedHandler: (() => void) | null = null

function liveUrl(): string {
  const scheme = window.location.protocol === "https:" ? "wss" : "ws"
  return `${scheme}://${window.location.host}/api/live`
}

function merge(message: LightLiveMessage) {
  const busy = (pending.get(message.id) ?? 0) > 0
  const exists = snapshot.lights.some((light) => light.id === message.id)
  if (!exists) {
    void loadLights()
    return
  }
  patchLight(message.id, (light) => ({
    ...light,
    online: message.online,
    address: message.address,
    running: message.running,
    state: busy ? light.state : { ...light.state, ...message.state },
  }))
}

function schedule() {
  if (!wanted || retryTimer !== null) return
  const delay = Math.min(15000, 1000 * 2 ** attempt) + Math.round(Math.random() * 400)
  attempt += 1
  retryTimer = window.setTimeout(() => {
    retryTimer = null
    connect()
  }, delay)
}

function connect() {
  if (!wanted || socket) return
  emit({ live: "connecting" })
  let opened: WebSocket
  try {
    opened = new WebSocket(liveUrl())
  } catch {
    emit({ live: "closed" })
    schedule()
    return
  }
  socket = opened
  opened.onopen = () => {
    attempt = 0
    emit({ live: "open" })
    void loadLights()
    reloadSyncIfLoaded()
  }
  opened.onmessage = (event) => {
    try {
      const message = JSON.parse(String(event.data)) as LiveMessage
      if (message.type === "light") merge(message)
      else if (message.type === "sync") applySyncMessage(message)
      else if (message.type === "sync_frame") applySyncFrame(message)
    } catch {}
  }
  opened.onclose = (event) => {
    if (socket === opened) socket = null
    emit({ live: "closed" })
    if (event.code === 4401) {
      wanted = false
      unauthorizedHandler?.()
      return
    }
    schedule()
  }
  opened.onerror = () => {
    opened.close()
  }
}

function onVisible() {
  if (document.visibilityState !== "visible" || !wanted) return
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer)
    retryTimer = null
  }
  attempt = 0
  if (socket && socket.readyState === WebSocket.OPEN) {
    void loadLights()
    return
  }
  if (!socket) connect()
}

export function startLive(onUnauthorizedSocket: () => void) {
  unauthorizedHandler = onUnauthorizedSocket
  if (wanted) return
  wanted = true
  attempt = 0
  document.addEventListener("visibilitychange", onVisible)
  window.addEventListener("online", onVisible)
  connect()
}

export function stopLive() {
  wanted = false
  document.removeEventListener("visibilitychange", onVisible)
  window.removeEventListener("online", onVisible)
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer)
    retryTimer = null
  }
  const current = socket
  socket = null
  if (current) {
    current.onclose = null
    current.close()
  }
  emit({ live: "idle" })
}

export function resetLights() {
  emit({ lights: [], loaded: false, error: null })
}

interface Resource<T> {
  data: T | null
  error: string | null
  loading: boolean
}

export function createResource<T>(fetcher: (signal?: AbortSignal) => Promise<T>) {
  let state: Resource<T> = { data: null, error: null, loading: false }
  let inflight: Promise<void> | null = null
  const subscribers = new Set<() => void>()
  const server: Resource<T> = { data: null, error: null, loading: false }

  function set(next: Partial<Resource<T>>) {
    state = { ...state, ...next }
    subscribers.forEach((listener) => listener())
  }

  function load(): Promise<void> {
    if (inflight) return inflight
    set({ loading: true })
    inflight = fetcher()
      .then((data) => set({ data, error: null, loading: false }))
      .catch((error: unknown) => {
        if (isUnauthorized(error)) set({ loading: false })
        else set({ error: errorMessage(error), loading: false })
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }

  function subscribeResource(listener: () => void) {
    subscribers.add(listener)
    if (state.data === null && !state.loading && state.error === null) void load()
    return () => {
      subscribers.delete(listener)
    }
  }

  function current(): Resource<T> {
    return state
  }

  function serverState(): Resource<T> {
    return server
  }

  function use(): Resource<T> {
    return useSyncExternalStore(subscribeResource, current, serverState)
  }

  function update(change: (data: T | null) => T) {
    set({ data: change(state.data) })
  }

  function reset() {
    state = { data: null, error: null, loading: false }
    subscribers.forEach((listener) => listener())
  }

  return { use, load, update, reset }
}

export const looksResource = createResource<Look[]>((signal) => api.looks(signal))
export const effectsResource = createResource<EffectInfo[]>((signal) => api.effects(signal))
export const schedulesResource = createResource<Schedule[]>((signal) => api.schedules(signal))
export const automationsResource = createResource<Automation[]>((signal) => api.automations(signal))
export const musicModesResource = createResource<MusicMode[]>((signal) => api.musicModes(signal))

const sceneCache = new Map<string, Resource<Scene[]>>()
const sceneListeners = new Set<() => void>()
const EMPTY_SCENES: Resource<Scene[]> = { data: null, error: null, loading: false }

function setScenes(model: string, next: Resource<Scene[]>) {
  sceneCache.set(model, next)
  sceneListeners.forEach((listener) => listener())
}

export async function loadScenes(lightId: number, model: string, refresh = false) {
  const key = model.toUpperCase()
  const previous = sceneCache.get(key) ?? EMPTY_SCENES
  setScenes(key, { ...previous, loading: true, error: null })
  try {
    const scenes = await api.scenes(lightId, refresh)
    setScenes(key, { data: scenes, error: null, loading: false })
  } catch (error) {
    setScenes(key, { ...previous, loading: false, error: isUnauthorized(error) ? null : errorMessage(error) })
  }
}

function subscribeScenes(listener: () => void) {
  sceneListeners.add(listener)
  return () => {
    sceneListeners.delete(listener)
  }
}

export function useScenes(lightId: number, model: string): Resource<Scene[]> {
  const key = model.toUpperCase()
  const resource = useSyncExternalStore(
    subscribeScenes,
    () => sceneCache.get(key) ?? EMPTY_SCENES,
    () => EMPTY_SCENES,
  )
  useEffect(() => {
    if (!sceneCache.has(key)) void loadScenes(lightId, key)
  }, [lightId, key])
  return resource
}
