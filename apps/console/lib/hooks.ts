"use client"

import * as React from "react"
import { toast } from "sonner"

export interface Throttle {
  run: (task: () => void) => void
  flush: (task: () => void) => void
  cancel: () => void
}

export function createThrottle(interval: number): Throttle {
  let last = 0
  let timer: number | null = null
  let next: (() => void) | null = null

  const fire = () => {
    timer = null
    if (!next) return
    const task = next
    next = null
    last = Date.now()
    task()
  }

  return {
    run(task) {
      next = task
      const wait = interval - (Date.now() - last)
      if (wait <= 0) {
        if (timer !== null) window.clearTimeout(timer)
        fire()
      } else if (timer === null) {
        timer = window.setTimeout(fire, wait)
      }
    },
    flush(task) {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      next = task
      fire()
    },
    cancel() {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      next = null
    },
  }
}

export function useThrottle(interval = 150): Throttle {
  const [throttle] = React.useState(() => createThrottle(interval))
  React.useEffect(() => () => throttle.cancel(), [throttle])
  return throttle
}

const clockListeners = new Set<() => void>()
let clockTimer: number | null = null

function subscribeClock(listener: () => void) {
  clockListeners.add(listener)
  if (clockTimer === null) {
    clockTimer = window.setInterval(() => clockListeners.forEach((item) => item()), 1000)
  }
  return () => {
    clockListeners.delete(listener)
    if (clockListeners.size === 0 && clockTimer !== null) {
      window.clearInterval(clockTimer)
      clockTimer = null
    }
  }
}

function clockSnapshot(): number {
  return Math.floor(Date.now() / 1000)
}

export function useNowSeconds(): number {
  return React.useSyncExternalStore(subscribeClock, clockSnapshot, () => 0)
}

export function useMediaQuery(query: string): boolean {
  const subscribe = React.useCallback(
    (listener: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", listener)
      return () => list.removeEventListener("change", listener)
    },
    [query],
  )
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)")
}

export async function copyText(text: string, label = "Copied") {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const area = document.createElement("textarea")
      area.value = text
      area.setAttribute("readonly", "")
      area.style.position = "fixed"
      area.style.opacity = "0"
      document.body.appendChild(area)
      area.select()
      document.execCommand("copy")
      document.body.removeChild(area)
    }
    toast.success(label)
  } catch {
    toast.error("Could not copy. Select the text and copy it yourself.")
  }
}
