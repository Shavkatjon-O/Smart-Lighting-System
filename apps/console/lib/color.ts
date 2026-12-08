export interface Rgb {
  r: number
  g: number
  b: number
}

export interface Hsv {
  h: number
  s: number
  v: number
}

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i

export function normalizeHex(value: string | null | undefined): string | null {
  if (!value) return null
  const match = HEX.exec(value.trim())
  if (!match) return null
  let body = match[1].toLowerCase()
  if (body.length === 3) body = body.split("").map((part) => part + part).join("")
  return `#${body}`
}

export function isHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value)
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

export function hexToRgb(hex: string): Rgb {
  const value = normalizeHex(hex) ?? "#000000"
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
  }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((part) => clampByte(part).toString(16).padStart(2, "0")).join("")}`
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const hue = ((h % 360) + 360) % 360
  const chroma = v * s
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = v - chroma
  let r = 0
  let g = 0
  let b = 0
  if (hue < 60) [r, g, b] = [chroma, x, 0]
  else if (hue < 120) [r, g, b] = [x, chroma, 0]
  else if (hue < 180) [r, g, b] = [0, chroma, x]
  else if (hue < 240) [r, g, b] = [0, x, chroma]
  else if (hue < 300) [r, g, b] = [x, 0, chroma]
  else [r, g, b] = [chroma, 0, x]
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 }
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  let h = 0
  if (delta > 0) {
    if (max === red) h = 60 * (((green - blue) / delta) % 6)
    else if (max === green) h = 60 * ((blue - red) / delta + 2)
    else h = 60 * ((red - green) / delta + 4)
  }
  return { h: (h + 360) % 360, s: max === 0 ? 0 : delta / max, v: max }
}

export function hsvToHex(hsv: Hsv): string {
  return rgbToHex(hsvToRgb(hsv))
}

export function hexToHsv(hex: string): Hsv {
  return rgbToHsv(hexToRgb(hex))
}

export function hueHex(hue: number, saturation = 1, value = 1): string {
  return hsvToHex({ h: hue, s: saturation, v: value })
}

export function kelvinToRgb(kelvin: number): Rgb {
  const temp = Math.max(1000, Math.min(40000, kelvin)) / 100
  let r: number
  let g: number
  let b: number
  if (temp <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(temp) - 161.1195681661
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492)
    b = 255
  }
  return { r: clampByte(r), g: clampByte(g), b: clampByte(b) }
}

export function kelvinToHex(kelvin: number): string {
  return rgbToHex(kelvinToRgb(kelvin))
}

export function mix(a: string, b: string, amount: number): string {
  const first = hexToRgb(a)
  const second = hexToRgb(b)
  const t = Math.max(0, Math.min(1, amount))
  return rgbToHex({
    r: first.r + (second.r - first.r) * t,
    g: first.g + (second.g - first.g) * t,
    b: first.b + (second.b - first.b) * t,
  })
}

export function scale(hex: string, level: number): string {
  const { r, g, b } = hexToRgb(hex)
  const t = Math.max(0, Math.min(1, level))
  return rgbToHex({ r: r * t, g: g * t, b: b * t })
}

export function average(colors: string[]): string {
  if (colors.length === 0) return "#000000"
  const sum = colors.reduce(
    (total, color) => {
      const rgb = hexToRgb(color)
      return { r: total.r + rgb.r, g: total.g + rgb.g, b: total.b + rgb.b }
    },
    { r: 0, g: 0, b: 0 },
  )
  return rgbToHex({ r: sum.r / colors.length, g: sum.g / colors.length, b: sum.b / colors.length })
}

export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  const channel = (value: number) => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function readableOn(hex: string): string {
  return luminance(hex) > 0.36 ? "#111111" : "#ffffff"
}

export function gradientBetween(from: string, to: string, count: number): string[] {
  if (count <= 1) return [normalizeHex(from) ?? "#ffffff"]
  return Array.from({ length: count }, (_, index) => mix(from, to, index / (count - 1)))
}

export function rainbow(count: number, offset = 0): string[] {
  return Array.from({ length: count }, (_, index) => hueHex(offset + (index / Math.max(count, 1)) * 360))
}

export function resample(colors: string[], count: number): string[] {
  if (count <= 0 || colors.length === 0) return []
  if (colors.length === count) return colors
  return Array.from({ length: count }, (_, index) => colors[Math.min(colors.length - 1, Math.floor((index * colors.length) / count))])
}

export function cssGradient(colors: string[], direction = "90deg"): string {
  if (colors.length === 0) return "transparent"
  if (colors.length === 1) return colors[0]
  const stops = colors.map((color, index) => `${color} ${((index / (colors.length - 1)) * 100).toFixed(1)}%`)
  return `linear-gradient(${direction}, ${stops.join(", ")})`
}

export function cssSteps(colors: string[], direction = "90deg"): string {
  if (colors.length === 0) return "transparent"
  if (colors.length === 1) return colors[0]
  const width = 100 / colors.length
  const stops = colors.map(
    (color, index) => `${color} ${(index * width).toFixed(2)}% ${((index + 1) * width).toFixed(2)}%`,
  )
  return `linear-gradient(${direction}, ${stops.join(", ")})`
}
