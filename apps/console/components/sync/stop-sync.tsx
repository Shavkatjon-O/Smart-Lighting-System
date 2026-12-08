"use client"

import { MonitorOffIcon } from "lucide-react"

import { Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { loadLights } from "@/lib/store"
import { stopSync, useSync } from "@/lib/sync"

export async function stopScreenSync() {
  if (await stopSync()) void loadLights()
}

export function StopSyncButton({ className, size = "xs" }: { className?: string; size?: "xs" | "sm" }) {
  const { action } = useSync()
  return (
    <Button variant="outline" size={size} className={className} disabled={action === "stop"} onClick={() => void stopScreenSync()}>
      {action === "stop" ? <Spinner className="size-3.5" /> : <MonitorOffIcon />}
      Stop screen sync
    </Button>
  )
}
