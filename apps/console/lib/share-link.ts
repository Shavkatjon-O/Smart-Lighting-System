import { packFrame, targetSize } from "@/lib/share-capture"
import type { ScreenSize } from "@/lib/types"

export type LinkPhase = "connecting" | "standby" | "sending"

export interface LinkStatus {
  phase: LinkPhase
  width: number
  height: number
  rate: number
  sent: number
}

export interface FrameGrabber {
  size(): ScreenSize | null
  grab(size: ScreenSize): Uint8ClampedArray | null
}

export interface LinkHandlers {
  status: (status: LinkStatus) => void
  closed: (code: number, opened: boolean) => void
}

const MAX_BUFFERED = 256 * 1024
const REPORT_INTERVAL = 1000
const RESEND_AFTER = 700
const RESEND_CHECK = 200

interface CaptureOrder {
  type: "capture"
  on: boolean
  width?: number
  fps?: number
}

function isCapture(value: unknown): value is CaptureOrder {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "capture"
}

export class ShareLink {
  private socket: WebSocket
  private grabber: FrameGrabber
  private handlers: LinkHandlers
  private on = false
  private width = 64
  private fps = 30
  private size: ScreenSize = { width: 0, height: 0 }
  private timer: ReturnType<typeof setInterval> | null = null
  private last: ArrayBuffer | null = null
  private due = 0
  private sentAt = 0
  private sent = 0
  private counted = 0
  private countedAt = 0
  private rate = 0
  private reportedAt = 0
  private greeted = false
  private opened = false
  private finished = false

  constructor(url: string, grabber: FrameGrabber, handlers: LinkHandlers) {
    this.grabber = grabber
    this.handlers = handlers
    this.socket = new WebSocket(url)
    this.socket.binaryType = "arraybuffer"
    this.socket.onopen = () => {
      this.opened = true
      this.greet()
      this.report(true)
    }
    this.socket.onmessage = (event) => this.receive(event.data)
    this.socket.onclose = (event) => this.finish(event.code)
    this.socket.onerror = () => {
      if (this.socket.readyState !== WebSocket.CLOSED) this.socket.close()
    }
    this.report(true)
  }

  greet() {
    if (this.greeted || !this.opened) return
    const screen = this.grabber.size()
    if (!screen) return
    this.greeted = true
    this.socket.send(JSON.stringify({ type: "hello", screen }))
  }

  offer() {
    if (!this.on || this.socket.readyState !== WebSocket.OPEN) return
    const now = performance.now()
    const interval = 1000 / this.fps
    if (now + interval * 0.25 < this.due) return
    this.due = Math.max(this.due, now - interval) + interval
    this.send(true)
  }

  close() {
    this.stopClock()
    if (this.socket.readyState === WebSocket.CONNECTING || this.socket.readyState === WebSocket.OPEN) {
      this.socket.close(1000)
    }
    this.finish(1000)
  }

  private receive(data: unknown) {
    if (typeof data !== "string") return
    let message: unknown
    try {
      message = JSON.parse(data)
    } catch {
      return
    }
    if (!isCapture(message)) return
    this.last = null
    this.rate = 0
    this.counted = this.sent
    this.countedAt = Date.now()
    if (!message.on) {
      this.on = false
      this.stopClock()
      this.report(true)
      return
    }
    this.on = true
    this.width = Math.max(1, Math.min(128, Math.round(message.width ?? this.width)))
    this.fps = Math.max(1, Math.min(60, Math.round(message.fps ?? this.fps)))
    this.due = performance.now() + 1000 / this.fps
    this.startClock()
    this.send(true)
    this.report(true)
  }

  private startClock() {
    this.stopClock()
    this.timer = setInterval(() => {
      if (performance.now() - this.sentAt >= RESEND_AFTER) this.send(false)
    }, RESEND_CHECK)
  }

  private stopClock() {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private send(fresh: boolean) {
    if (!this.on || this.socket.readyState !== WebSocket.OPEN) return
    this.greet()
    if (this.socket.bufferedAmount > MAX_BUFFERED) return
    const screen = this.grabber.size()
    if (!screen) return
    const size = targetSize(this.width, screen)
    if (size.width !== this.size.width || size.height !== this.size.height) {
      this.size = size
      this.last = null
    }
    const rgba = fresh || !this.last ? this.grabber.grab(size) : null
    if (rgba) this.last = packFrame(rgba, size)
    if (!this.last) return
    this.socket.send(this.last)
    this.sentAt = performance.now()
    this.sent += 1
    this.report(false)
  }

  private report(force: boolean) {
    const now = Date.now()
    if (!force && now - this.reportedAt < REPORT_INTERVAL) return
    this.reportedAt = now
    if (this.on && now - this.countedAt >= REPORT_INTERVAL / 2) {
      this.rate = Math.round(((this.sent - this.counted) * 1000) / (now - this.countedAt))
      this.counted = this.sent
      this.countedAt = now
    }
    this.handlers.status({
      phase: !this.opened ? "connecting" : this.on ? "sending" : "standby",
      width: this.size.width,
      height: this.size.height,
      rate: this.rate,
      sent: this.sent,
    })
  }

  private finish(code: number) {
    if (this.finished) return
    this.finished = true
    this.stopClock()
    this.last = null
    this.handlers.closed(code, this.opened)
  }
}
