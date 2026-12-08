import type {
  Action,
  Automation,
  AutomationBody,
  EffectInfo,
  GroupResults,
  HookAccepted,
  Light,
  LightUpdate,
  Look,
  MusicMode,
  ScanResult,
  Scene,
  Schedule,
  ScheduleBody,
  SyncSettings,
  SyncView,
} from "@/lib/types"

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

interface RequestOptions {
  method?: Method
  body?: unknown
  signal?: AbortSignal
  quiet401?: boolean
}

const unauthorizedListeners = new Set<() => void>()

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener)
  return () => {
    unauthorizedListeners.delete(listener)
  }
}

function sentence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return trimmed
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

function messageFromDetail(detail: unknown): string | null {
  if (typeof detail === "string") return sentence(detail)
  if (Array.isArray(detail)) {
    const first = detail[0] as { loc?: unknown[]; msg?: string } | undefined
    if (!first?.msg) return null
    const field = Array.isArray(first.loc)
      ? first.loc.filter((part) => part !== "body" && typeof part === "string").join(" ")
      : ""
    return field ? `${sentence(field)}: ${first.msg}` : sentence(first.msg)
  }
  return null
}

async function parseError(response: Response): Promise<ApiError> {
  let message = `Request failed with status ${response.status}`
  try {
    const data = (await response.json()) as { detail?: unknown }
    message = messageFromDetail(data?.detail) ?? message
  } catch {
    if (response.status >= 502 && response.status <= 504) message = "The lighting service is not responding"
  }
  return new ApiError(response.status, message)
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal, quiet401 = false } = options
  const headers: Record<string, string> = { Accept: "application/json" }
  if (body !== undefined) headers["Content-Type"] = "application/json"
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
      signal,
    })
  } catch (error) {
    if (isAbort(error)) throw error
    throw new ApiError(0, "Cannot reach the lighting service")
  }
  if (response.status === 401 && !quiet401) {
    unauthorizedListeners.forEach((listener) => listener())
  }
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return "Something went wrong"
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

function lightPath(id: number): string {
  return `/lights/${encodeURIComponent(String(id))}`
}

export const api = {
  session: (signal?: AbortSignal) => request<{ signed_in: boolean }>("/auth/session", { signal, quiet401: true }),
  login: (password: string) =>
    request<{ signed_in: boolean }>("/auth/login", { method: "POST", body: { password }, quiet401: true }),
  logout: () => request<{ signed_in: boolean }>("/auth/logout", { method: "POST", quiet401: true }),
  token: () => request<{ token: string }>("/auth/token", { method: "POST" }),
  health: (signal?: AbortSignal) =>
    request<{ status: string; lights: number; online: number }>("/health", { signal, quiet401: true }),

  lights: (signal?: AbortSignal) => request<Light[]>("/lights", { signal }),
  light: (id: number, signal?: AbortSignal) => request<Light>(lightPath(id), { signal }),
  scan: () => request<ScanResult>("/lights/scan", { method: "POST" }),
  addLight: (address: string) => request<ScanResult>("/lights/add", { method: "POST", body: { address } }),
  updateLight: (id: number, body: LightUpdate) => request<Light>(lightPath(id), { method: "PATCH", body }),
  deleteLight: (id: number) => request<void>(lightPath(id), { method: "DELETE" }),
  refreshLight: (id: number) => request<Light>(`${lightPath(id)}/refresh`, { method: "POST" }),
  act: (id: number, action: Action) =>
    request<Light>(`${lightPath(id)}/action`, { method: "POST", body: { action } }),
  stop: (id: number) => request<Light>(`${lightPath(id)}/stop`, { method: "POST" }),
  actGroup: (lightIds: number[], action: Action) =>
    request<{ results: GroupResults }>("/actions", { method: "POST", body: { light_ids: lightIds, action } }),

  effects: (signal?: AbortSignal) => request<EffectInfo[]>("/effects", { signal }),
  musicModes: (signal?: AbortSignal) => request<MusicMode[]>("/effects/music", { signal }),
  scenes: (lightId: number, refresh = false, signal?: AbortSignal) =>
    request<Scene[]>(`/scenes?light_id=${encodeURIComponent(String(lightId))}${refresh ? "&refresh=true" : ""}`, {
      signal,
    }),

  looks: (signal?: AbortSignal) => request<Look[]>("/looks", { signal }),
  createLook: (name: string, action: Action) => request<Look>("/looks", { method: "POST", body: { name, action } }),
  captureLook: (name: string, lightId: number) =>
    request<Look>("/looks/capture", { method: "POST", body: { name, light_id: lightId } }),
  updateLook: (id: number, body: { name?: string; action?: Action; position?: number }) =>
    request<Look>(`/looks/${id}`, { method: "PATCH", body }),
  deleteLook: (id: number) => request<void>(`/looks/${id}`, { method: "DELETE" }),
  applyLook: (id: number, lightIds: number[]) =>
    request<{ results: GroupResults }>(`/looks/${id}/apply`, { method: "POST", body: { light_ids: lightIds } }),

  schedules: (signal?: AbortSignal) => request<Schedule[]>("/schedules", { signal }),
  createSchedule: (body: ScheduleBody) => request<Schedule>("/schedules", { method: "POST", body }),
  updateSchedule: (id: number, body: Partial<ScheduleBody>) =>
    request<Schedule>(`/schedules/${id}`, { method: "PATCH", body }),
  deleteSchedule: (id: number) => request<void>(`/schedules/${id}`, { method: "DELETE" }),
  runSchedule: (id: number) => request<{ results: GroupResults }>(`/schedules/${id}/run`, { method: "POST" }),

  automations: (signal?: AbortSignal) => request<Automation[]>("/automations", { signal }),
  createAutomation: (body: AutomationBody) => request<Automation>("/automations", { method: "POST", body }),
  updateAutomation: (id: number, body: Partial<AutomationBody>) =>
    request<Automation>(`/automations/${id}`, { method: "PATCH", body }),
  deleteAutomation: (id: number) => request<void>(`/automations/${id}`, { method: "DELETE" }),
  rotateAutomation: (id: number) => request<Automation>(`/automations/${id}/rotate`, { method: "POST" }),
  testAutomation: (id: number, variant?: string) =>
    request<HookAccepted>(
      `/automations/${id}/test${variant ? `?variant=${encodeURIComponent(variant)}` : ""}`,
      { method: "POST" },
    ),

  sync: (signal?: AbortSignal) => request<SyncView>("/sync", { signal }),
  saveSync: (settings: SyncSettings) => request<SyncView>("/sync/settings", { method: "PUT", body: settings }),
  startSync: () => request<SyncView>("/sync/start", { method: "POST" }),
  stopSync: () => request<SyncView>("/sync/stop", { method: "POST" }),
}

export function failedResults(results: GroupResults): string[] {
  return Object.entries(results)
    .filter(([, status]) => status !== "ok")
    .map(([id, status]) => `${id}: ${status}`)
}
