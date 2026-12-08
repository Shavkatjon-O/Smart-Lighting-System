import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface WindowState {
  bounds: Bounds | null
  maximized: boolean
  trayNoticeShown: boolean
}

function bounds(value: unknown): Bounds | null {
  if (typeof value !== "object" || value === null) return null
  const { x, y, width, height } = value as Record<string, unknown>
  const numbers = [x, y, width, height]
  if (!numbers.every((item) => typeof item === "number" && Number.isFinite(item))) return null
  if ((width as number) < 200 || (height as number) < 200) return null
  return { x: x as number, y: y as number, width: width as number, height: height as number }
}

export function loadState(file: string): WindowState {
  try {
    const stored = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
    return {
      bounds: bounds(stored.bounds),
      maximized: stored.maximized === true,
      trayNoticeShown: stored.trayNoticeShown === true,
    }
  } catch {
    return { bounds: null, maximized: false, trayNoticeShown: false }
  }
}

export function saveState(file: string, state: WindowState): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(state))
}
