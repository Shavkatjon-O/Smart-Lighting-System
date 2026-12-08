import { join } from "node:path"

import { app } from "electron"

export interface Locations {
  console: string
  service: string
  icon: string
  data: string
  logs: string
}

export function locations(): Locations {
  const executable = process.platform === "win32" ? "smart-lighting-service.exe" : "smart-lighting-service"
  const root = app.getAppPath()
  const consoleDir = app.isPackaged ? join(process.resourcesPath, "console") : join(root, "..", "console", "out")
  const serviceDir = app.isPackaged
    ? join(process.resourcesPath, "service")
    : join(root, "dist", "smart-lighting-service")
  return {
    console: consoleDir,
    service: join(serviceDir, executable),
    icon: join(consoleDir, "icon-192.png"),
    data: app.getPath("userData"),
    logs: app.getPath("logs"),
  }
}
