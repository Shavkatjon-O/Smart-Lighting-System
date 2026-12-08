import { Downscaler } from "@/lib/share-capture"
import { ShareLink, type FrameGrabber, type LinkStatus } from "@/lib/share-link"
import type { ScreenSize } from "@/lib/types"

export type WorkerCommand = { type: "start"; url: string; readable: ReadableStream<VideoFrame> } | { type: "stop" }

export type WorkerReport = { type: "status"; status: LinkStatus } | { type: "closed"; code: number; opened: boolean }

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerCommand>) => void) | null
  postMessage: (message: WorkerReport) => void
  close: () => void
}

const scope = globalThis as unknown as WorkerScope

class LatestFrame implements FrameGrabber {
  private frame: VideoFrame | null = null
  private dimensions: ScreenSize | null = null
  private scaler = new Downscaler()
  private disposed = false

  push(frame: VideoFrame) {
    if (this.disposed) {
      frame.close()
      return
    }
    this.frame?.close()
    this.frame = frame
    this.dimensions = { width: frame.displayWidth, height: frame.displayHeight }
  }

  size(): ScreenSize | null {
    return this.dimensions
  }

  grab(size: ScreenSize): Uint8ClampedArray | null {
    if (!this.frame || !this.dimensions) return null
    return this.scaler.draw(this.frame, this.dimensions, size)
  }

  dispose() {
    this.disposed = true
    this.frame?.close()
    this.frame = null
  }
}

let link: ShareLink | null = null
let reader: ReadableStreamDefaultReader<VideoFrame> | null = null
const latest = new LatestFrame()

async function pump(stream: ReadableStream<VideoFrame>) {
  reader = stream.getReader()
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done || !value) break
      latest.push(value)
      link?.greet()
      link?.offer()
    }
  } catch {
    return
  }
}

function shutdown() {
  void reader?.cancel().catch(() => undefined)
  reader = null
  latest.dispose()
  link?.close()
  link = null
}

scope.onmessage = (event) => {
  const command = event.data
  if (command.type === "stop") {
    shutdown()
    scope.close()
    return
  }
  link = new ShareLink(command.url, latest, {
    status: (status) => scope.postMessage({ type: "status", status }),
    closed: (code, opened) => {
      scope.postMessage({ type: "closed", code, opened })
      shutdown()
    },
  })
  void pump(command.readable)
}
