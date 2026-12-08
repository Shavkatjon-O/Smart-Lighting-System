import { BrowserWindow, nativeTheme, screen, shell } from "electron"

import { opensOutside, sameOrigin } from "./links.js"
import type { Bounds, WindowState } from "./state.js"

const LIGHT = "#f5f5f3"
const DARK = "#0b0b0c"
const WIDTH = 1280
const HEIGHT = 820

function visible(bounds: Bounds): boolean {
  return screen.getAllDisplays().some(({ workArea }) => {
    const width = Math.min(bounds.x + bounds.width, workArea.x + workArea.width) - Math.max(bounds.x, workArea.x)
    const height = Math.min(bounds.y + bounds.height, workArea.y + workArea.height) - Math.max(bounds.y, workArea.y)
    return width >= 120 && height >= 80
  })
}

export interface WindowOptions {
  icon: string
  state: WindowState
  show: boolean
  origin: () => string | null
}

export function openWindow(options: WindowOptions): BrowserWindow {
  const placed = options.state.bounds && visible(options.state.bounds) ? options.state.bounds : null
  const window = new BrowserWindow({
    ...(placed ?? { width: WIDTH, height: HEIGHT }),
    minWidth: 360,
    minHeight: 540,
    show: false,
    title: "Smart Lighting System",
    icon: options.icon,
    backgroundColor: nativeTheme.shouldUseDarkColors ? DARK : LIGHT,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  if (options.state.maximized) window.maximize()
  if (options.show) window.show()

  const outside = (url: string) => {
    if (opensOutside(url)) void shell.openExternal(url)
  }
  window.webContents.setWindowOpenHandler(({ url }) => {
    outside(url)
    return { action: "deny" }
  })
  window.webContents.on("will-navigate", (event, url) => {
    const origin = options.origin()
    if (origin && sameOrigin(url, origin)) return
    event.preventDefault()
    outside(url)
  })
  return window
}

export function windowState(window: BrowserWindow, previous: WindowState): WindowState {
  return {
    bounds: window.isMaximized() || window.isMinimized() ? previous.bounds : window.getBounds(),
    maximized: window.isMaximized(),
    trayNoticeShown: previous.trayNoticeShown,
  }
}
