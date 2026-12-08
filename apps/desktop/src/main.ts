import { join } from "node:path"

import { app, type BrowserWindow, dialog, Menu, Notification, session, type Tray } from "electron"

import { setStartAtLogin, startedHidden, startsAtLogin } from "./autostart.js"
import { allowScreenCapture } from "./capture.js"
import { loadCredentials } from "./credentials.js"
import { serviceEnvironment, systemTimezone } from "./environment.js"
import { sameOrigin } from "./links.js"
import { freePort } from "./network.js"
import { locations } from "./paths.js"
import { type Launch, Service } from "./service.js"
import { onSignOut, signIn, trustOrigin } from "./session.js"
import { loadState, saveState, type WindowState } from "./state.js"
import { createTray } from "./tray.js"
import { openWindow, windowState } from "./window.js"

const APP_ID = "uz.smartlighting.desktop"
const PORT = 8761
const START_TIMEOUT = 60_000
const CRASH_WINDOW = 60_000
const CRASH_LIMIT = 3

const service = new Service()
const crashes: number[] = []
let window: BrowserWindow | null = null
let tray: Tray | null = null
let origin: string | null = null
let state: WindowState = { bounds: null, maximized: false, trayNoticeShown: false }
let stateFile = ""
let logFile = ""
let password = ""
let quitting = false
let stopped = false
let renewing = false

function reveal(): void {
  if (!window) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function remember(): void {
  if (!window || !stateFile) return
  state = windowState(window, state)
  saveState(stateFile, state)
}

function fail(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  dialog.showErrorBox("Smart Lighting System", `${message}\n\nThe service log is ${logFile}`)
  quitting = true
  app.quit()
}

async function boot(launch: Launch): Promise<void> {
  if (!origin) throw new Error("no port was chosen for the lighting service")
  service.start(launch)
  await service.ready(origin, START_TIMEOUT)
  await signIn(session.defaultSession, origin, password)
  await window?.loadURL(`${origin}/`)
}

async function recover(launch: Launch): Promise<void> {
  if (quitting) return
  const now = Date.now()
  crashes.push(now)
  while (crashes.length > 0 && now - crashes[0] > CRASH_WINDOW) crashes.shift()
  if (crashes.length > CRASH_LIMIT) {
    fail(new Error("The lighting service keeps stopping."))
    return
  }
  try {
    await boot(launch)
  } catch (error) {
    fail(error)
  }
}

async function renew(): Promise<void> {
  if (renewing || !origin || quitting) return
  renewing = true
  const target = origin
  await signIn(session.defaultSession, target, password)
    .then(() => window?.loadURL(`${target}/`))
    .catch(() => undefined)
  renewing = false
}

function closeToTray(event: Electron.Event): void {
  remember()
  if (quitting) return
  event.preventDefault()
  window?.hide()
  if (state.trayNoticeShown || !Notification.isSupported()) return
  new Notification({
    title: "Smart Lighting System is still running",
    body: "Schedules, automations and screen sync keep working. Quit from the tray icon.",
  }).show()
  state = { ...state, trayNoticeShown: true }
  saveState(stateFile, state)
}

async function start(): Promise<void> {
  app.setAppUserModelId(APP_ID)
  Menu.setApplicationMenu(null)
  const places = locations()
  stateFile = join(places.data, "window.json")
  logFile = join(places.logs, "service.log")
  state = loadState(stateFile)
  window = openWindow({ icon: places.icon, state, show: !startedHidden(process.argv), origin: () => origin })
  window.on("close", closeToTray)
  tray = createTray(places.icon, { open: reveal, quit: () => app.quit(), startsAtLogin, setStartAtLogin })

  const credentials = loadCredentials(join(places.data, "credentials.json"))
  password = credentials.password
  const port = await freePort(PORT)
  origin = `http://127.0.0.1:${port}`
  trustOrigin(session.defaultSession, () => origin, sameOrigin)
  allowScreenCapture(session.defaultSession)
  const launch: Launch = {
    executable: places.service,
    args: ["--exit-with-stdin"],
    cwd: places.data,
    log: logFile,
    env: serviceEnvironment(process.env, {
      port,
      data: places.data,
      console: places.console,
      password: credentials.password,
      secret: credentials.secret,
      timezone: systemTimezone(),
    }),
  }
  await boot(launch)
  service.onExit = () => void recover(launch)
  onSignOut(session.defaultSession, () => void renew())
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", reveal)
  app.on("window-all-closed", () => undefined)
  app.on("before-quit", (event) => {
    quitting = true
    if (stopped) return
    event.preventDefault()
    remember()
    void service.stop().finally(() => {
      stopped = true
      tray?.destroy()
      app.quit()
    })
  })
  app.whenReady().then(start).catch(fail)
}
