"use client"

import * as React from "react"
import { toast } from "sonner"

import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { countLabel } from "@/lib/format"
import { setLights } from "@/lib/store"

export function useScan() {
  const [scanning, setScanning] = React.useState(false)
  const scan = React.useCallback(async () => {
    setScanning(true)
    try {
      const result = await api.scan()
      setLights(result.lights)
      if (result.found === 0) toast.info("No lights answered. Check that they are on the same network.")
      else if (result.added > 0) toast.success(`Found ${countLabel(result.found, "light")}, ${result.added} new`)
      else toast.success(`Found ${countLabel(result.found, "light")}, all already added`)
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    } finally {
      setScanning(false)
    }
  }, [])
  return { scanning, scan }
}
