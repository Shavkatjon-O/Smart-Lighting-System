import { cssGradient, gradientBetween, kelvinToHex, rainbow } from "@/lib/color"
import type { Action, EffectInfo, Light, Look, MusicMode } from "@/lib/types"

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

export const WEEKDAYS = [0, 1, 2, 3, 4]
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

export const DEFAULT_MUSIC_MODE = 5
export const DEFAULT_SENSITIVITY = 80

export function musicModeLabel(mode: number, modes?: MusicMode[] | null): string {
  return modes?.find((item) => item.code === mode)?.name ?? `Mode ${mode}`
}

export function formatKelvin(kelvin: number): string {
  return `${Math.round(kelvin)} K`
}

export function whiteName(kelvin: number): string {
  if (kelvin < 3200) return "Warm white"
  if (kelvin < 4800) return "Neutral white"
  if (kelvin < 6000) return "Daylight"
  return "Cool white"
}

export function titleCase(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function effectTitle(name: string, effects: EffectInfo[] | null | undefined): string {
  return effects?.find((effect) => effect.name === name)?.title ?? titleCase(name)
}

export function modeLabel(light: Light, effects?: EffectInfo[] | null, modes?: MusicMode[] | null): string {
  const { state } = light
  if (!light.online) return "Offline"
  if (!state.on) return "Off"
  switch (state.mode) {
    case "color":
      return "Color"
    case "white":
      return state.kelvin ? `${whiteName(state.kelvin)}, ${formatKelvin(state.kelvin)}` : "White"
    case "segments":
      return "Segments"
    case "effect":
      return state.effect ? effectTitle(state.effect.name, effects) : "Effect"
    case "scene":
      return state.scene?.name || "Scene"
    case "music":
      return state.music ? `Music, ${musicModeLabel(state.music.mode, modes)}` : "Music"
    case "sync":
      return state.sync?.source ? `Screen sync from ${state.sync.source}` : "Screen sync"
    default:
      return "On"
  }
}

function paramColors(params: Record<string, unknown>): string[] {
  const colors: string[] = []
  if (Array.isArray(params.colors)) colors.push(...params.colors.map(String))
  if (typeof params.color === "string") colors.push(params.color)
  return colors
}

export const EFFECT_SWATCHES: Record<string, string[]> = {
  rainbow: rainbow(6),
  cycle: rainbow(6),
  lava: ["#500000", "#dc1e00", "#ff6400", "#a00028"],
  fire: ["#c81400", "#ff5a00", "#ffb414", "#ffe678"],
  police: ["#ff0000", "#0028ff"],
  sunrise: ["#3c0000", "#b41e00", "#ff6e14", "#ffbe6e", "#ffebcd"],
}

export function stateColors(light: Light): string[] {
  const { state } = light
  switch (state.mode) {
    case "color":
      return state.color ? [state.color] : []
    case "white":
      return state.kelvin ? [kelvinToHex(state.kelvin)] : []
    case "segments":
      return state.segments ?? []
    case "effect": {
      if (!state.effect) return []
      const fromParams = paramColors(state.effect.params)
      return fromParams.length > 0 ? fromParams : (EFFECT_SWATCHES[state.effect.name] ?? [])
    }
    default:
      return state.color ? [state.color] : []
  }
}

export function accentFill(light: Light, direction = "180deg"): string | null {
  if (!light.online || !light.state.on) return null
  const colors = stateColors(light)
  if (colors.length === 0) return null
  return colors.length === 1 ? colors[0] : cssGradient(colors, direction)
}

export function actionColors(action: Action): string[] {
  switch (action.kind) {
    case "color":
      return [action.color]
    case "white":
      return [kelvinToHex(action.kelvin)]
    case "segments":
      return action.colors
    case "effect": {
      const fromParams = paramColors(action.params)
      return fromParams.length > 0 ? fromParams : (EFFECT_SWATCHES[action.effect] ?? [])
    }
    case "flash":
      return [action.color]
    case "power":
      return action.on ? [kelvinToHex(3000)] : ["#1a1a1a"]
    case "brightness":
      return gradientBetween("#2a2a2a", "#fff4e0", 2)
    default:
      return []
  }
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`
}

export function actionSummary(
  action: Action,
  context: { effects?: EffectInfo[] | null; looks?: Look[] | null; modes?: MusicMode[] | null } = {},
): string {
  const brightness = "brightness" in action && typeof action.brightness === "number" ? `, ${action.brightness}%` : ""
  switch (action.kind) {
    case "power":
      return action.on ? "Turn on" : "Turn off"
    case "brightness":
      return `Brightness ${action.value}%`
    case "color":
      return `Color ${action.color.toUpperCase()}${brightness}`
    case "white":
      return `${whiteName(action.kelvin)}, ${formatKelvin(action.kelvin)}${brightness}`
    case "segments":
      return `Segments, ${plural(action.colors.length, "color")}${brightness}`
    case "effect": {
      const title = effectTitle(action.effect, context.effects)
      const minutes = Number(action.params.minutes)
      const duration = Number.isFinite(minutes) && minutes > 0 ? `, ${plural(minutes, "minute")}` : ""
      return `${title}${duration}${brightness}`
    }
    case "scene":
      return `Scene ${action.name || action.code}${brightness}`
    case "music":
      return `Music, ${musicModeLabel(action.mode, context.modes)}, sensitivity ${action.sensitivity}`
    case "flash":
      return `Flash ${plural(action.times, "time")}`
    case "look": {
      const look = context.looks?.find((item) => item.id === action.look_id)
      return look ? `Look ${look.name}` : `Look ${action.look_id}`
    }
  }
}

export function daysSummary(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b)
  if (sorted.length === 0) return "No days"
  if (sorted.length === 7) return "Every day"
  if (sorted.join() === WEEKDAYS.join()) return "Weekdays"
  if (sorted.join() === "5,6") return "Weekends"
  const names = sorted.map((day) => DAY_NAMES[day])
  if (names.length === 1) return names[0]
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
}

export function formatMoment(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "Never"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "Unknown"
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, now)) return `Today at ${formatClock(date)}`
  if (sameDay(date, tomorrow)) return `Tomorrow at ${formatClock(date)}`
  if (sameDay(date, yesterday)) return `Yesterday at ${formatClock(date)}`
  const day = date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
  return `${day} at ${formatClock(date)}`
}

export function formatAgo(iso: string | null, nowMs: number): string {
  if (!iso) return "Never"
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return "Unknown"
  const seconds = Math.round((then - nowMs) / 1000)
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "long" })
  const abs = Math.abs(seconds)
  if (abs < 45) return "Just now"
  if (abs < 3600) return format.format(Math.round(seconds / 60), "minute")
  if (abs < 86400) return format.format(Math.round(seconds / 3600), "hour")
  return format.format(Math.round(seconds / 86400), "day")
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`
}

export function formatSeconds(seconds: number): string {
  if (seconds % 3600 === 0) return plural(seconds / 3600, "hour")
  if (seconds % 60 === 0) return plural(seconds / 60, "minute")
  return plural(seconds, "second")
}

export function countLabel(count: number, word: string): string {
  return plural(count, word)
}

export function targetsSummary(lightIds: number[], lights: Light[]): string {
  if (lightIds.length === 0) return "All lights"
  const names = lightIds.map((id) => lights.find((light) => light.id === id)?.name ?? `Light ${id}`)
  if (names.length <= 2) return names.join(" and ")
  return `${names[0]} and ${names.length - 1} more`
}
