"use client"

import * as React from "react"

import { BrandMark } from "@/components/shell/brand"
import { Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ApiError, api, errorMessage } from "@/lib/api"

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password) {
      setError("Enter the password")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.login(password)
      onSignedIn()
    } catch (err) {
      setBusy(false)
      setPassword("")
      setError(err instanceof ApiError && err.status === 401 ? "Wrong password" : errorMessage(err))
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 pt-safe pb-safe">
      <form onSubmit={submit} noValidate className="flex w-full max-w-[360px] flex-col gap-6">
        <div className="flex flex-col items-start gap-4">
          <BrandMark className="size-12 rounded-[14px] [&>span]:h-2 [&>span]:w-8" />
          <div className="flex flex-col gap-1">
            <h1 className="text-[24px] font-semibold tracking-tight text-foreground">Smart Lighting</h1>
            <p className="text-[14px] text-text-3">Sign in to control the lights at home.</p>
          </div>
        </div>
        <input type="text" name="username" autoComplete="username" value="Smart Lighting" readOnly hidden />
        <div className="flex flex-col gap-2">
          <label htmlFor="password" className="text-[13px] font-medium text-text-2">
            Password
          </label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            autoFocus
            className="h-12 text-[16px] md:h-11"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "password-error" : undefined}
          />
          {error ? (
            <p id="password-error" role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          ) : null}
        </div>
        <Button type="submit" disabled={busy} className="h-12 text-[15px] md:h-11">
          {busy ? <Spinner className="text-primary-foreground" /> : null}
          Sign in
        </Button>
      </form>
    </main>
  )
}
