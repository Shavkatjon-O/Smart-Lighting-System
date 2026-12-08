import type { Light, ScreenSize, SyncFrameCounts, SyncLightSettings, SyncSettings, SyncSource } from "@/lib/types"

export const DEFAULT_ASPECT = 16 / 9
export const DEFAULT_DEPTH = 0.25

export const SMOOTHING_RANGE = { min: 0, max: 2000, step: 20 }
export const SATURATION_RANGE = { min: 0.5, max: 2, step: 0.05 }
export const FPS_RANGE = { min: 10, max: 40, step: 1 }
export const DEPTH_RANGE = { min: 0.05, max: 1, step: 0.05 }

export const FRAME_SIDES: { key: keyof SyncFrameCounts; label: string }[] = [
  { key: "left", label: "Left" },
  { key: "top", label: "Top" },
  { key: "right", label: "Right" },
  { key: "bottom", label: "Bottom" },
]

export function segmentCount(light: Light): number {
  return Math.max(1, light.segments || 1)
}

export function sourceAspect(source: SyncSource | null): number {
  const size: ScreenSize | null = source?.screen ?? (source ? { width: source.width, height: source.height } : null)
  if (!size || size.width <= 0 || size.height <= 0) return DEFAULT_ASPECT
  return size.width / size.height
}

export function defaultFrame(segments: number, aspect = DEFAULT_ASPECT): SyncFrameCounts {
  if (segments < 3) return { left: 0, top: segments, right: 0, bottom: 0 }
  let side = Math.max(1, Math.round(segments / (2 + aspect)))
  if (segments - side * 2 < 1) side = Math.floor((segments - 1) / 2)
  return { left: side, top: segments - side * 2, right: side, bottom: 0 }
}

export function defaultLightSettings(lightId: number): SyncLightSettings {
  return { light_id: lightId, layout: "columns", edge: "full", depth: DEFAULT_DEPTH, reverse: false, frame: null }
}

function isDefaultEntry(entry: SyncLightSettings): boolean {
  return entry.layout === "columns" && entry.edge === "full" && !entry.reverse && entry.depth === DEFAULT_DEPTH
}

export function canSync(light: Light): boolean {
  return light.capabilities.realtime
}

export function syncableLights(lights: Light[]): Light[] {
  return lights.filter(canSync)
}

export function lightEntries(settings: SyncSettings, lights: Light[]): SyncLightSettings[] {
  if (settings.lights.length > 0) return settings.lights
  return syncableLights(lights).map((light) => defaultLightSettings(light.id))
}

export function frameCounts(entry: SyncLightSettings, light: Light, aspect = DEFAULT_ASPECT): SyncFrameCounts {
  return entry.frame ?? defaultFrame(segmentCount(light), aspect)
}

export function frameTotal(frame: SyncFrameCounts | null): number {
  if (!frame) return 0
  return frame.left + frame.top + frame.right + frame.bottom
}

export function lightProblem(entry: SyncLightSettings, light: Light | undefined): string | null {
  if (!light) return null
  if (entry.layout !== "frame" || !entry.frame) return null
  const segments = segmentCount(light)
  const total = frameTotal(entry.frame)
  if (total === segments) return null
  return `The sides of ${light.name} add up to ${total}, but it has ${segments} segments`
}

export function settingsProblem(settings: SyncSettings, lights: Light[]): string | null {
  for (const entry of settings.lights) {
    const problem = lightProblem(
      entry,
      lights.find((light) => light.id === entry.light_id),
    )
    if (problem) return problem
  }
  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, places: number): number {
  const factor = 10 ** places
  return Math.round(value * factor) / factor
}

export function cleanSettings(settings: SyncSettings, lights: Light[]): SyncSettings {
  const entries = settings.lights.map((entry) => ({
    light_id: entry.light_id,
    layout: entry.layout,
    edge: entry.edge,
    depth: round(clamp(entry.depth, DEPTH_RANGE.min, DEPTH_RANGE.max), 2),
    reverse: entry.reverse,
    frame: entry.layout === "frame" ? entry.frame : null,
  }))
  const everyone = syncableLights(lights).map((light) => light.id)
  const chosen = entries.map((entry) => entry.light_id)
  const automatic =
    everyone.length > 0 &&
    chosen.length === everyone.length &&
    everyone.every((id) => chosen.includes(id)) &&
    entries.every(isDefaultEntry)
  return {
    lights: automatic ? [] : entries,
    smoothing: Math.round(clamp(settings.smoothing, SMOOTHING_RANGE.min, SMOOTHING_RANGE.max)),
    saturation: round(clamp(settings.saturation, SATURATION_RANGE.min, SATURATION_RANGE.max), 2),
    brightness: settings.brightness === null ? null : Math.round(clamp(settings.brightness, 1, 100)),
    black_bars: settings.black_bars,
    fps: Math.round(clamp(settings.fps, FPS_RANGE.min, FPS_RANGE.max)),
  }
}

export function sameSettings(a: SyncSettings, b: SyncSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export interface LayoutCell {
  x: number
  y: number
  width: number
  height: number
  segment: number
}

export function layoutCells(entry: SyncLightSettings, segments: number, width: number, height: number): LayoutCell[] {
  if (entry.layout === "average") return [{ x: 0, y: 0, width, height, segment: 0 }]
  if (entry.layout === "frame") {
    const frame = entry.frame ?? defaultFrame(segments, width / height)
    const thickness = Math.min(width, height) * clamp(entry.depth, DEPTH_RANGE.min, DEPTH_RANGE.max)
    const cells: Omit<LayoutCell, "segment">[] = []
    for (let index = 0; index < frame.left; index += 1) {
      const size = height / frame.left
      cells.push({ x: 0, y: height - size * (index + 1), width: thickness, height: size })
    }
    const inner = width - (frame.left > 0 ? thickness : 0) - (frame.right > 0 ? thickness : 0)
    const start = frame.left > 0 ? thickness : 0
    for (let index = 0; index < frame.top; index += 1) {
      const size = inner / frame.top
      cells.push({ x: start + size * index, y: 0, width: size, height: thickness })
    }
    for (let index = 0; index < frame.right; index += 1) {
      const size = height / frame.right
      cells.push({ x: width - thickness, y: size * index, width: thickness, height: size })
    }
    for (let index = 0; index < frame.bottom; index += 1) {
      const size = inner / frame.bottom
      cells.push({ x: start + inner - size * (index + 1), y: height - thickness, width: size, height: thickness })
    }
    const count = cells.length
    return cells.map((cell, index) => ({ ...cell, segment: entry.reverse ? count - 1 - index : index }))
  }
  const band = entry.edge === "full" ? height : height * clamp(entry.depth, DEPTH_RANGE.min, DEPTH_RANGE.max)
  const top = entry.edge === "bottom" ? height - band : 0
  const size = width / segments
  return Array.from({ length: segments }, (_, index) => ({
    x: size * index,
    y: top,
    width: size,
    height: band,
    segment: entry.reverse ? segments - 1 - index : index,
  }))
}
