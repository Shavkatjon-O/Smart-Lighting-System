export type LightMode = "unknown" | "color" | "white" | "segments" | "effect" | "scene" | "music" | "sync"

export interface Capabilities {
  power: boolean
  brightness: boolean
  color: boolean
  kelvin_min: number
  kelvin_max: number
  segments: number
  realtime: boolean
  scenes: boolean
  music: boolean
  gradient: boolean
}

export interface EffectState {
  name: string
  params: Record<string, unknown>
  started: number
}

export interface SceneState {
  code: number
  name: string
  parameter: string | null
}

export interface MusicState {
  mode: number
  sensitivity: number
}

export interface LightSyncState {
  source: string
}

export interface LightState {
  on: boolean
  brightness: number
  mode: LightMode
  color: string | null
  kelvin: number | null
  segments: string[] | null
  effect: EffectState | null
  scene: SceneState | null
  music: MusicState | null
  sync?: LightSyncState | null
}

export interface Light {
  id: number
  device_id: string
  model: string
  model_name: string
  name: string
  room: string | null
  address: string | null
  segments: number
  position: number
  hidden: boolean
  online: boolean
  running: boolean
  capabilities: Capabilities
  versions: Record<string, string>
  state: LightState
  last_seen_at: string | null
}

export interface LightUpdate {
  name?: string
  room?: string | null
  segments?: number
  position?: number
  hidden?: boolean
}

export interface ScanResult {
  found: number
  added: number
  lights: Light[]
}

export interface PowerAction {
  kind: "power"
  on: boolean
}

export interface BrightnessAction {
  kind: "brightness"
  value: number
}

export interface ColorAction {
  kind: "color"
  color: string
  brightness?: number | null
}

export interface WhiteAction {
  kind: "white"
  kelvin: number
  brightness?: number | null
}

export interface SegmentsAction {
  kind: "segments"
  colors: string[]
  brightness?: number | null
}

export interface EffectAction {
  kind: "effect"
  effect: string
  params: Record<string, unknown>
  brightness?: number | null
}

export interface SceneAction {
  kind: "scene"
  code: number
  name: string
  parameter?: string | null
  brightness?: number | null
}

export interface MusicAction {
  kind: "music"
  mode: number
  sensitivity: number
}

export interface MusicMode {
  code: number
  name: string
}

export interface FlashAction {
  kind: "flash"
  color: string
  times: number
  period: number
}

export interface LookAction {
  kind: "look"
  look_id: number
}

export type Action =
  | PowerAction
  | BrightnessAction
  | ColorAction
  | WhiteAction
  | SegmentsAction
  | EffectAction
  | SceneAction
  | MusicAction
  | FlashAction
  | LookAction

export type ActionKind = Action["kind"]

export type GroupResults = Record<string, string>

export interface EffectParameter {
  key: string
  label: string
  kind: "number" | "color" | "colors"
  default: number | string | string[]
  minimum: number | null
  maximum: number | null
  step: number | null
}

export interface EffectInfo {
  name: string
  title: string
  description: string
  category: string
  finite: boolean
  finish: string
  parameters: EffectParameter[]
}

export interface Scene {
  id: string
  name: string
  category: string
  code: number
  parameter: string | null
  kind: number
  version: number
  icon: string | null
}

export interface Look {
  id: number
  name: string
  action: Action
  position: number
  created_at: string
}

export interface Schedule {
  id: number
  name: string
  enabled: boolean
  time: string
  days: number[]
  light_ids: number[]
  action: Action
  last_fired_at: string | null
  next_run_at: string | null
}

export interface ScheduleBody {
  name: string
  enabled: boolean
  time: string
  days: number[]
  light_ids: number[]
  action: Action
}

export interface Automation {
  id: number
  name: string
  enabled: boolean
  light_ids: number[]
  action: Action
  variants: Record<string, Action>
  restore_after: number | null
  trigger_count: number
  last_triggered_at: string | null
  hook_url: string
}

export interface AutomationBody {
  name: string
  enabled: boolean
  light_ids: number[]
  action: Action
  variants: Record<string, Action>
  restore_after: number | null
}

export interface HookAccepted {
  accepted: boolean
  automation: string
  variant: string | null
}

export type SyncLayout = "columns" | "frame" | "average"

export type SyncEdge = "full" | "top" | "bottom"

export interface SyncFrameCounts {
  left: number
  top: number
  right: number
  bottom: number
}

export interface SyncLightSettings {
  light_id: number
  layout: SyncLayout
  edge: SyncEdge
  depth: number
  reverse: boolean
  frame: SyncFrameCounts | null
}

export interface SyncSettings {
  lights: SyncLightSettings[]
  smoothing: number
  saturation: number
  brightness: number | null
  black_bars: boolean
  fps: number
}

export interface ScreenSize {
  width: number
  height: number
}

export interface SyncSource {
  id: string
  name: string
  kind: "agent" | "browser"
  width: number
  height: number
  fps: number
  since: number
  screen: ScreenSize | null
}

export interface SyncView {
  enabled: boolean
  running: boolean
  settings: SyncSettings
  source: SyncSource | null
  sources: SyncSource[]
  lights: number[]
}

export interface LightLiveMessage {
  type: "light"
  id: number
  online: boolean
  address: string | null
  state: LightState
  running: boolean
}

export interface SyncLiveMessage extends SyncView {
  type: "sync"
}

export interface SyncFrameMessage {
  type: "sync_frame"
  colors: Record<string, string[]>
}

export type LiveMessage = LightLiveMessage | SyncLiveMessage | SyncFrameMessage
