"use client"

import * as React from "react"
import { CircleAlertIcon } from "lucide-react"

import { SignIn } from "@/components/shell/sign-in"
import { EmptyState, Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { api, errorMessage, isAbort, onUnauthorized } from "@/lib/api"
import {
  automationsResource,
  effectsResource,
  loadLights,
  looksResource,
  musicModesResource,
  resetLights,
  schedulesResource,
  startLive,
  stopLive,
} from "@/lib/store"
import { stopShare } from "@/lib/share"
import { resetSync } from "@/lib/sync"

type Status = "checking" | "in" | "out" | "error"

interface AuthValue {
  signOut: () => Promise<void>
}

const AuthContext = React.createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = React.useContext(AuthContext)
  if (!value) throw new Error("useAuth needs an AuthGate")
  return value
}

function resetAll() {
  resetLights()
  looksResource.reset()
  schedulesResource.reset()
  automationsResource.reset()
  effectsResource.reset()
  musicModesResource.reset()
  resetSync()
  stopShare()
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<Status>("checking")
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => onUnauthorized(() => setStatus("out")), [])

  React.useEffect(() => {
    const controller = new AbortController()
    api
      .session(controller.signal)
      .then(({ signed_in }) => setStatus(signed_in ? "in" : "out"))
      .catch((err: unknown) => {
        if (isAbort(err)) return
        setError(errorMessage(err))
        setStatus("error")
      })
    return () => controller.abort()
  }, [attempt])

  React.useEffect(() => {
    if (status !== "in") return
    void loadLights()
    startLive(() => setStatus("out"))
    return () => {
      stopLive()
      resetAll()
    }
  }, [status])

  const signOut = React.useCallback(async () => {
    try {
      await api.logout()
    } catch {}
    setStatus("out")
  }, [])

  const value = React.useMemo<AuthValue>(() => ({ signOut }), [signOut])

  if (status === "checking") {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="size-5" />
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <EmptyState icon={<CircleAlertIcon />} title="Cannot reach the lighting service">
          <span>{error}</span>
          <Button
            variant="outline"
            onClick={() => {
              setStatus("checking")
              setAttempt((value) => value + 1)
            }}
          >
            Try again
          </Button>
        </EmptyState>
      </div>
    )
  }

  if (status === "out") return <SignIn onSignedIn={() => setStatus("in")} />

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
