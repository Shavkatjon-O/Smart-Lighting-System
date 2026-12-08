"use client"

import { useSyncExternalStore } from "react"

import { Downscaler, browserName, sourceUrl } from "@/lib/share-capture"
import { ShareLink, type FrameGrabber, type LinkStatus } from "@/lib/share-link"
import type { WorkerCommand, WorkerReport } from "@/lib/share-worker"
import type { ScreenSize } from "@/lib/types"

export type SharePhase = "idle" | "picking" | "connecting" | "standby" | "sending" | "error"

export interface ShareSnapshot {
  phase: SharePhase
  name: string
  background: boolean
  width: number
  height: number
  rate: number
  sent: number
  error: string | null
}

export interface ShareSupport {
  available: boolean
  secure: boolean
  background: boolean
}

type ProcessorClass = new (init: { track: MediaStreamTrack; maxBufferSize?: number }) => {
  readable: ReadableStream<VideoFrame>
}

interface Session {
  stream: MediaStream
  worker: Worker | null
  link: ShareLink | null
  video: HTMLVideoElement | null
  grabber: VideoGrabber | null
}

const FALLBACK_INTERVAL = 1000 / 30
const CAPTURE: DisplayMediaStreamOptions = {
  video: { displaySurface: "monitor", frameRate: { max: 30 }, width: { max: 640 } },
  audio: false,
}

const IDLE: ShareSnapshot = {
  phase: "idle",
  name: "",
  background: false,
  width: 0,
  height: 0,
  rate: 0,
  sent: 0,
  error: null,
}

let snapshot: ShareSnapshot = IDLE
let session: Session | null = null
const listeners = new Set<() => void>()
let support: ShareSupport | null = null

function emit(next: Partial<ShareSnapshot>) {
  snapshot = { ...snapshot, ...next }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useShare(): ShareSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => IDLE,
  )
}

function processorClass(): ProcessorClass | null {
  const candidate = (globalThis as unknown as { MediaStreamTrackProcessor?: ProcessorClass }).MediaStreamTrackProcessor
  return typeof candidate === "function" && typeof Worker !== "undefined" ? candidate : null
}

function detectSupport(): ShareSupport {
  if (!support) {
    const secure = typeof window !== "undefined" && window.isSecureContext
    const available = typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function"
    support = { available, secure, background: available && processorClass() !== null }
  }
  return support
}

function subscribeNothing() {
  return () => undefined
}

export function useShareSupport(): ShareSupport | null {
  return useSyncExternalStore(subscribeNothing, detectSupport, () => null)
}

function closeMessage(code: number, opened: boolean): string | null {
  if (code === 1000) return null
  if (code === 4401) return "Sign in again to share this screen"
  if (code === 4400) return "The lighting service could not read the shared picture"
  return opened ? "The connection to the lighting service closed" : "Could not connect to the lighting service"
}

function applyStatus(status: LinkStatus) {
  emit({ phase: status.phase, width: status.width, height: status.height, rate: status.rate, sent: status.sent })
}

function teardown(current: Session) {
  current.stream.getTracks().forEach((track) => track.stop())
  if (current.worker) {
    current.worker.postMessage({ type: "stop" } satisfies WorkerCommand)
    const worker = current.worker
    setTimeout(() => worker.terminate(), 1000)
    current.worker = null
  }
  current.grabber?.stop()
  current.grabber = null
  current.link?.close()
  current.link = null
  if (current.video) {
    current.video.pause()
    current.video.srcObject = null
    current.video.remove()
    current.video = null
  }
}

function finish(current: Session, error: string | null) {
  if (session !== current) return
  session = null
  teardown(current)
  emit({ ...IDLE, phase: error ? "error" : "idle", name: snapshot.name, error })
}

export function stopShare() {
  if (session) finish(session, null)
}

class VideoGrabber implements FrameGrabber {
  private video: HTMLVideoElement
  private scaler = new Downscaler()
  private timer: ReturnType<typeof setInterval> | null = null
  private stopped = false

  constructor(video: HTMLVideoElement) {
    this.video = video
  }

  follow(onFrame: () => void) {
    if (typeof this.video.requestVideoFrameCallback !== "function") {
      this.timer = setInterval(onFrame, FALLBACK_INTERVAL)
      return
    }
    const next = () => {
      this.video.requestVideoFrameCallback(() => {
        if (this.stopped) return
        onFrame()
        next()
      })
    }
    next()
  }

  stop() {
    this.stopped = true
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }

  size(): ScreenSize | null {
    const { videoWidth, videoHeight } = this.video
    return videoWidth > 0 && videoHeight > 0 ? { width: videoWidth, height: videoHeight } : null
  }

  grab(size: ScreenSize): Uint8ClampedArray | null {
    const from = this.size()
    return from ? this.scaler.draw(this.video, from, size) : null
  }
}

function startInWorker(current: Session, track: MediaStreamTrack, url: string): boolean {
  const Processor = processorClass()
  if (!Processor) return false
  let worker: Worker
  try {
    worker = new Worker(new URL("./share-worker.ts", import.meta.url), { type: "module" })
  } catch {
    return false
  }
  try {
    const processor = new Processor({ track, maxBufferSize: 2 })
    current.worker = worker
    worker.onmessage = (event: MessageEvent<WorkerReport>) => {
      if (session !== current) return
      const report = event.data
      if (report.type === "status") applyStatus(report.status)
      else finish(current, closeMessage(report.code, report.opened))
    }
    worker.onerror = () => finish(current, "Sharing stopped because of an error in this browser")
    const command: WorkerCommand = { type: "start", url, readable: processor.readable }
    worker.postMessage(command, [processor.readable as unknown as Transferable])
    return true
  } catch {
    worker.terminate()
    current.worker = null
    return false
  }
}

function startOnPage(current: Session, url: string) {
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.autoplay = true
  video.setAttribute("aria-hidden", "true")
  video.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none"
  video.srcObject = current.stream
  document.body.appendChild(video)
  void video.play().catch(() => undefined)
  current.video = video
  const grabber = new VideoGrabber(video)
  current.grabber = grabber
  const link = new ShareLink(url, grabber, {
    status: (status) => {
      if (session === current) applyStatus(status)
    },
    closed: (code, opened) => finish(current, closeMessage(code, opened)),
  })
  current.link = link
  video.addEventListener("loadedmetadata", () => link.greet(), { once: true })
  grabber.follow(() => {
    link.greet()
    link.offer()
  })
}

export async function startShare() {
  const { available } = detectSupport()
  if (session || !available) return
  const name = browserName(navigator.userAgent)
  emit({ ...IDLE, phase: "picking", name })
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(CAPTURE)
  } catch (error) {
    const cancelled = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "AbortError")
    emit({ ...IDLE, name, phase: cancelled ? "idle" : "error", error: cancelled ? null : "This browser could not share the screen" })
    return
  }
  const track = stream.getVideoTracks()[0]
  if (!track) {
    stream.getTracks().forEach((item) => item.stop())
    emit({ ...IDLE, name, phase: "error", error: "The shared screen has no picture" })
    return
  }
  try {
    track.contentHint = "motion"
  } catch {}
  const current: Session = { stream, worker: null, link: null, video: null, grabber: null }
  session = current
  track.addEventListener("ended", () => finish(current, null))
  const url = sourceUrl(window.location, name)
  const background = startInWorker(current, track, url)
  emit({ phase: "connecting", background })
  if (!background) startOnPage(current, url)
}
