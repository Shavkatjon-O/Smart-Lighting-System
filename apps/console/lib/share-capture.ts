import type { ScreenSize } from "@/lib/types"

export const MAX_WIDTH = 128
export const MAX_HEIGHT = 64
export const STEP_FACTOR = 4

type Surface = OffscreenCanvas | HTMLCanvasElement
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

interface Layer {
  canvas: Surface
  context: Context
}

function createLayer(width: number, height: number, readable: boolean): Layer | null {
  const options: CanvasRenderingContext2DSettings = { alpha: false, willReadFrequently: readable }
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext("2d", options)
    return context ? { canvas, context } : null
  }
  if (typeof document === "undefined") return null
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", options)
  return context ? { canvas, context } : null
}

function sized(layer: Layer | null, width: number, height: number, readable: boolean): Layer | null {
  if (!layer) return createLayer(width, height, readable)
  if (layer.canvas.width !== width) layer.canvas.width = width
  if (layer.canvas.height !== height) layer.canvas.height = height
  return layer
}

function smooth(context: Context) {
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
}

export function targetSize(requested: number, screen: ScreenSize): ScreenSize {
  const width = Math.max(1, Math.min(MAX_WIDTH, Math.round(requested) || 1))
  const ratio = screen.width > 0 ? screen.height / screen.width : 9 / 16
  const height = Math.max(1, Math.min(MAX_HEIGHT, Math.round(width * ratio)))
  return { width, height }
}

function boxAverage(data: Uint8ClampedArray, stageWidth: number, to: ScreenSize, factor: number): Uint8ClampedArray {
  const output = new Uint8ClampedArray(to.width * to.height * 4)
  const area = factor * factor
  for (let y = 0; y < to.height; y += 1) {
    for (let x = 0; x < to.width; x += 1) {
      let red = 0
      let green = 0
      let blue = 0
      for (let row = 0; row < factor; row += 1) {
        let offset = ((y * factor + row) * stageWidth + x * factor) * 4
        for (let column = 0; column < factor; column += 1, offset += 4) {
          red += data[offset]
          green += data[offset + 1]
          blue += data[offset + 2]
        }
      }
      const target = (y * to.width + x) * 4
      output[target] = red / area
      output[target + 1] = green / area
      output[target + 2] = blue / area
      output[target + 3] = 255
    }
  }
  return output
}

export class Downscaler {
  private middle: Layer | null = null
  private stage: Layer | null = null

  draw(source: CanvasImageSource, from: ScreenSize, to: ScreenSize): Uint8ClampedArray | null {
    const factor = Math.max(
      1,
      Math.min(STEP_FACTOR, Math.floor(from.width / to.width), Math.floor(from.height / to.height)),
    )
    const stageWidth = to.width * factor
    const stageHeight = to.height * factor
    this.stage = sized(this.stage, stageWidth, stageHeight, true)
    if (!this.stage) return null
    const stage = this.stage.context
    smooth(stage)
    if (from.width > stageWidth * STEP_FACTOR || from.height > stageHeight * STEP_FACTOR) {
      const middleWidth = stageWidth * STEP_FACTOR
      const middleHeight = stageHeight * STEP_FACTOR
      this.middle = sized(this.middle, middleWidth, middleHeight, false)
      if (!this.middle) return null
      smooth(this.middle.context)
      this.middle.context.drawImage(source, 0, 0, middleWidth, middleHeight)
      stage.drawImage(this.middle.canvas, 0, 0, stageWidth, stageHeight)
    } else {
      stage.drawImage(source, 0, 0, stageWidth, stageHeight)
    }
    const data = stage.getImageData(0, 0, stageWidth, stageHeight).data
    return factor === 1 ? data : boxAverage(data, stageWidth, to, factor)
  }
}

export function packFrame(rgba: Uint8ClampedArray, size: ScreenSize): ArrayBuffer {
  const pixels = size.width * size.height
  const buffer = new ArrayBuffer(4 + pixels * 3)
  const header = new DataView(buffer)
  header.setUint16(0, size.width, false)
  header.setUint16(2, size.height, false)
  const rgb = new Uint8Array(buffer, 4)
  for (let pixel = 0, from = 0, to = 0; pixel < pixels; pixel += 1, from += 4, to += 3) {
    rgb[to] = rgba[from]
    rgb[to + 1] = rgba[from + 1]
    rgb[to + 2] = rgba[from + 2]
  }
  return buffer
}

export function sourceUrl(origin: { protocol: string; host: string }, name: string): string {
  const scheme = origin.protocol === "https:" ? "wss" : "ws"
  return `${scheme}://${origin.host}/api/sync/source?name=${encodeURIComponent(name)}&kind=browser`
}

export function browserName(userAgent: string): string {
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Chrome\//.test(userAgent)
          ? "Chrome"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Browser"
  const system = /Windows/.test(userAgent)
    ? "Windows"
    : /Android/.test(userAgent)
      ? "Android"
      : /iPhone|iPad/.test(userAgent)
        ? "iOS"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /CrOS/.test(userAgent)
            ? "ChromeOS"
            : /Linux/.test(userAgent)
              ? "Linux"
              : ""
  return system ? `${browser} on ${system}` : browser
}
