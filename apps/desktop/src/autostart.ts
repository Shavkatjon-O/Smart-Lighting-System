import { mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

import { app } from "electron"

import { desktopEntry } from "./desktop-entry.js"

const HIDDEN = "--hidden"

function entryFile(): string {
  return join(app.getPath("appData"), "autostart", "smart-lighting-system.desktop")
}

function command(): string[] {
  return app.isPackaged ? [process.execPath, HIDDEN] : [process.execPath, app.getAppPath(), HIDDEN]
}

export function startsAtLogin(): boolean {
  if (process.platform === "linux") return existsSync(entryFile())
  return app.getLoginItemSettings({ args: [HIDDEN] }).openAtLogin
}

export function setStartAtLogin(on: boolean): void {
  if (process.platform === "linux") {
    if (!on) {
      rmSync(entryFile(), { force: true })
      return
    }
    mkdirSync(join(app.getPath("appData"), "autostart"), { recursive: true })
    writeFileSync(entryFile(), desktopEntry(command()))
    return
  }
  app.setLoginItemSettings({ openAtLogin: on, args: [HIDDEN] })
}

export function startedHidden(argv: string[]): boolean {
  return argv.includes(HIDDEN)
}
