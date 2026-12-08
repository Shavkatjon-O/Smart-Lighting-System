import { hexToRgb, hsvToRgb, rgbToHex, type Rgb } from "@/lib/color"
import type { EffectInfo, EffectParameter } from "@/lib/types"

type Params = Record<string, unknown>
type Renderer = (t: number, n: number, p: Params) => Rgb[]

const BLACK: Rgb = { r: 0, g: 0, b: 0 }

function num(p: Params, key: string, fallback: number): number {
  const value = Number(p[key])
  return Number.isFinite(value) ? value : fallback
}

function col(p: Params, key: string, fallback: string): Rgb {
  const value = p[key]
  return hexToRgb(typeof value === "string" ? value : fallback)
}

function pal(p: Params, key: string, fallback: string[]): Rgb[] {
  const value = p[key]
  const list = Array.isArray(value) && value.length > 0 ? value.map(String) : fallback
  return list.map((item) => hexToRgb(item))
}

function scaled(color: Rgb, level: number): Rgb {
  const t = Math.max(0, level)
  return { r: Math.min(255, color.r * t), g: Math.min(255, color.g * t), b: Math.min(255, color.b * t) }
}

function mixed(a: Rgb, b: Rgb, t: number): Rgb {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }
}

function hsv(hue: number): Rgb {
  return hsvToRgb({ h: (((hue % 1) + 1) % 1) * 360, s: 1, v: 1 })
}

function lattice(seed: number): number {
  let value = (Math.imul(seed | 0, 374761393) + 668265263) >>> 0
  value = Math.imul((value ^ (value >>> 13)) >>> 0, 1274126177) >>> 0
  return ((value ^ (value >>> 16)) & 0xffff) / 0xffff
}

function noise(channel: number, time: number): number {
  const base = Math.floor(time)
  const fraction = time - base
  const smooth = fraction * fraction * (3 - 2 * fraction)
  const first = lattice(channel * 7919 + base)
  const second = lattice(channel * 7919 + base + 1)
  return first + (second - first) * smooth
}

function along(colors: Rgb[], position: number): Rgb {
  if (colors.length === 1) return colors[0]
  const wrapped = (((position % 1) + 1) % 1) * colors.length
  const index = Math.floor(wrapped)
  return mixed(colors[index % colors.length], colors[(index + 1) % colors.length], wrapped - index)
}

function fill(n: number, color: Rgb): Rgb[] {
  return Array.from({ length: n }, () => color)
}

function range(n: number, make: (i: number) => Rgb): Rgb[] {
  return Array.from({ length: n }, (_, i) => make(i))
}

const FIRE: Rgb[] = [
  { r: 20, g: 0, b: 0 },
  { r: 200, g: 20, b: 0 },
  { r: 255, g: 90, b: 0 },
  { r: 255, g: 180, b: 20 },
  { r: 255, g: 230, b: 120 },
]

const DAWN: Rgb[] = [
  { r: 0, g: 0, b: 0 },
  { r: 60, g: 0, b: 0 },
  { r: 180, g: 30, b: 0 },
  { r: 255, g: 110, b: 20 },
  { r: 255, g: 190, b: 110 },
  { r: 255, g: 235, b: 205 },
]

const LAVA: Rgb[] = [
  { r: 80, g: 0, b: 0 },
  { r: 220, g: 30, b: 0 },
  { r: 255, g: 100, b: 0 },
  { r: 160, g: 0, b: 40 },
]

function waves(fallback: string[]): Renderer {
  return (t, n, p) => {
    const colors = pal(p, "colors", fallback)
    const speed = num(p, "speed", 3)
    return range(n, (i) => {
      const x = i / Math.max(n, 1)
      const position =
        0.5 +
        0.35 * Math.sin(2 * Math.PI * (x * 1.3 + (t * speed) / 20)) +
        0.15 * Math.sin(2 * Math.PI * (x * 3.1 - (t * speed) / 13))
      const level = 0.55 + 0.45 * Math.sin(2 * Math.PI * (x * 2.2 + (t * speed) / 17))
      return scaled(along(colors, position), level)
    })
  }
}

const RENDERERS: Record<string, Renderer> = {
  rainbow: (t, n, p) => {
    const offset = (t * num(p, "speed", 3)) / 10
    const spread = num(p, "spread", 1)
    return range(n, (i) => hsv(offset + (i / Math.max(n, 1)) * spread))
  },
  cycle: (t, n, p) => fill(n, hsv((t * num(p, "speed", 3)) / 30)),
  gradient: (t, n, p) => {
    const colors = pal(p, "colors", ["#ff3c00", "#ff00a0", "#5a00ff"])
    const shift = (t * num(p, "speed", 0)) / 30
    return range(n, (i) => along(colors, i / Math.max(n, 1) + shift))
  },
  aurora: waves(["#00ff80", "#00c8c8", "#6a00ff", "#00ff40"]),
  ocean: waves(["#001060", "#0050ff", "#00b4ff", "#003cb4"]),
  lava: (t, n, p) => range(n, (i) => along(LAVA, noise(Math.floor(i / 2), (t * num(p, "speed", 1)) / 3 + i * 0.15))),
  candle: (t, n, p) => {
    const base = col(p, "color", "#ff7a1a")
    const depth = num(p, "flicker", 0.45)
    return range(n, (i) => {
      const level = 1 - depth * (0.6 * noise(Math.floor(i / 3), t * 6) + 0.4 * noise(100 + i, t * 13))
      return scaled(base, Math.max(0.05, level))
    })
  },
  fire: (t, n, p) =>
    range(n, (i) => {
      const height = i / Math.max(n - 1, 1)
      let heat = 0.55 * noise(i, t * num(p, "speed", 3) * 4) + 0.45 * noise(50 + i, t * 9)
      heat = Math.max(0, Math.min(1, heat * (1.2 - 0.5 * height)))
      return along(FIRE, (heat * (FIRE.length - 1)) / FIRE.length)
    }),
  breathe: (t, n, p) => {
    const period = num(p, "period", 5)
    const level = 0.06 + 0.94 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / period))
    return fill(n, scaled(col(p, "color", "#0050ff"), level))
  },
  twinkle: (t, n, p) => {
    const base = col(p, "background", "#000a28")
    const spark = col(p, "color", "#ffffff")
    const density = num(p, "density", 0.35)
    return range(n, (i) => {
      const value = noise(i * 31 + 7, t * 1.7)
      const level = Math.max(0, (value - (1 - density)) / Math.max(density, 0.01))
      return mixed(base, spark, Math.min(1, level))
    })
  },
  scanner: (t, n, p) => {
    const head = ((Math.sin(t * num(p, "speed", 2.2)) + 1) / 2) * (n - 1)
    const width = num(p, "width", 2)
    const base = col(p, "color", "#ff0000")
    return range(n, (i) => scaled(base, Math.max(0, 1 - Math.abs(i - head) / width)))
  },
  meteor: (t, n, p) => {
    const base = col(p, "color", "#a0d2ff")
    const tail = num(p, "tail", 6)
    const span = n + tail
    const head = (t * num(p, "speed", 8)) % span
    return range(n, (i) => {
      const distance = head - i
      const level = distance >= 0 && distance <= tail ? 1 - distance / tail : 0
      return scaled(base, Math.pow(level, 1.6))
    })
  },
  chase: (t, n, p) => {
    const colors = pal(p, "colors", ["#ff0000", "#00ff00", "#0000ff"])
    const step = Math.floor(t * num(p, "speed", 6))
    const span = Math.floor(num(p, "gap", 2)) + 1
    return range(n, (i) =>
      (i + step) % span === 0 ? colors[Math.floor((i + step) / span) % colors.length] : BLACK,
    )
  },
  heartbeat: (t, n, p) => {
    const beat = ((t * num(p, "bpm", 60)) / 60) % 1
    const level = Math.max(
      Math.exp(-((beat - 0.08) ** 2) / 0.002),
      0.7 * Math.exp(-((beat - 0.28) ** 2) / 0.002),
    )
    return fill(n, scaled(col(p, "color", "#ff1478"), 0.08 + 0.92 * level))
  },
  police: (t, n, p) => {
    const phase = Math.floor(t * num(p, "rate", 6)) % 4
    const half = Math.floor(n / 2)
    const red = { r: 255, g: 0, b: 0 }
    const blue = { r: 0, g: 40, b: 255 }
    if (phase < 2) return [...fill(half, phase === 0 ? red : BLACK), ...fill(n - half, BLACK)]
    return [...fill(half, BLACK), ...fill(n - half, phase === 2 ? blue : BLACK)]
  },
  strobe: (t, n, p) => fill(n, (t * num(p, "rate", 4)) % 1 < 0.5 ? col(p, "color", "#ffffff") : BLACK),
  sunrise: (t, n, p) => {
    const total = Math.max(num(p, "minutes", 20) * 60, 1)
    const progress = Math.min(1, t / total)
    const middle = (n - 1) / 2
    return range(n, (i) => {
      const lead = Math.min(1, progress * (1 + 0.25 * (1 - Math.abs(i - middle) / Math.max(middle, 1))))
      return along(DAWN, (lead * (DAWN.length - 1)) / DAWN.length)
    })
  },
  focus: (t, n, p) => {
    const total = Math.max(num(p, "minutes", 25) * 60, 1)
    const done = Math.min(1, t / total)
    const finished = col(p, "finished", "#ff3c00")
    if (done >= 1) return fill(n, (t - total) % 1 < 0.5 ? finished : BLACK)
    const base = col(p, "color", "#00c864")
    const active = done < 0.85 ? base : mixed(base, finished, (done - 0.85) / 0.15)
    const amount = done * n
    return range(n, (i) => {
      if (i + 1 <= amount) return active
      if (i < amount) return scaled(active, amount - i)
      return scaled(active, 0.04)
    })
  },
}

const PREVIEW_LOOP = 6

export function renderFrame(name: string, t: number, n: number, params: Params): string[] {
  const renderer = RENDERERS[name]
  if (!renderer) return Array.from({ length: n }, () => "#000000")
  return renderer(t, n, params).map(rgbToHex)
}

export function previewFrame(effect: EffectInfo, t: number, n: number, params: Params): string[] {
  if (!effect.finite) return renderFrame(effect.name, t, n, params)
  const total = Math.max(num(params, "minutes", 1) * 60, 1)
  const loop = t % (PREVIEW_LOOP + 1.5)
  const time = loop <= PREVIEW_LOOP ? (loop / PREVIEW_LOOP) * total : total + (loop - PREVIEW_LOOP)
  return renderFrame(effect.name, time, n, params)
}

export function defaultParams(effect: EffectInfo): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const parameter of effect.parameters) {
    values[parameter.key] = Array.isArray(parameter.default) ? [...parameter.default] : parameter.default
  }
  return values
}

export function mergeParams(effect: EffectInfo, params: Record<string, unknown> | undefined): Record<string, unknown> {
  const values = defaultParams(effect)
  if (!params) return values
  for (const parameter of effect.parameters) {
    if (parameter.key in params) values[parameter.key] = params[parameter.key]
  }
  return values
}

export function effectDuration(effect: EffectInfo, params: Record<string, unknown>): number | null {
  if (!effect.finite) return null
  const minutes = Number(params.minutes ?? 0)
  return (Number.isFinite(minutes) ? minutes : 0) * 60
}

export function groupByCategory(effects: EffectInfo[]): { category: string; effects: EffectInfo[] }[] {
  const groups: { category: string; effects: EffectInfo[] }[] = []
  for (const effect of effects) {
    const group = groups.find((item) => item.category === effect.category)
    if (group) group.effects.push(effect)
    else groups.push({ category: effect.category, effects: [effect] })
  }
  return groups
}

export function parameterNumber(parameter: EffectParameter, value: unknown): number {
  const number = Number(value)
  if (Number.isFinite(number)) return number
  const fallback = Number(parameter.default)
  return Number.isFinite(fallback) ? fallback : 0
}
