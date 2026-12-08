"use client"

import * as React from "react"
import { KeyRoundIcon, LogOutIcon, PlusIcon, RadarIcon } from "lucide-react"
import { toast } from "sonner"

import { CodeBlock } from "@/components/automations/code-block"
import { useScan } from "@/components/lights/use-scan"
import { useAuth } from "@/components/shell/auth-gate"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { Field, Panel, Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { countLabel } from "@/lib/format"
import { setLights, useLights } from "@/lib/store"

const ADDRESS = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/

function validAddress(value: string): boolean {
  const match = ADDRESS.exec(value)
  return Boolean(match && match.slice(1).every((part) => Number(part) <= 255))
}

function AddByAddress() {
  const [address, setAddress] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = address.trim()
    if (!validAddress(value)) {
      toast.error("Enter an IPv4 address such as 192.168.1.50")
      return
    }
    setBusy(true)
    try {
      const result = await api.addLight(value)
      setLights(result.lights)
      if (result.found === 0) toast.error(`No light answered at ${value}`)
      else if (result.added > 0) toast.success(`Added ${countLabel(result.added, "light")}`)
      else toast.success("That light is already added")
      setAddress("")
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Field
        label="Add by address"
        htmlFor="light-address"
        hint="Use this when a light does not answer the scan, for example on another subnet."
      >
        <div className="flex gap-2">
          <Input
            id="light-address"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="192.168.1.50"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            className="font-data"
          />
          <Button type="submit" variant="outline" disabled={busy || !address.trim()}>
            {busy ? <Spinner /> : <PlusIcon />}
            Add
          </Button>
        </div>
      </Field>
    </form>
  )
}

function TokenPanel() {
  const [token, setToken] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [origin] = React.useState(() => (typeof window === "undefined" ? "" : window.location.origin))
  const create = async () => {
    setBusy(true)
    try {
      const result = await api.token()
      setToken(result.token)
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel
      title="Token for scripts"
      description="Scripts send it as a bearer token to use the same API as this app. It lasts as long as a sign-in."
    >
      <div className="flex flex-col gap-4">
        {token ? (
          <>
            <CodeBlock title="Token" code={token} />
            <CodeBlock
              title="Example"
              code={`curl -fsS -H "Authorization: Bearer ${token}" \\\n  ${origin}/api/lights`}
            />
            <p className="text-[12px] text-text-3">
              Anyone with this token controls the lights. Keep it in a secret store, not in code.
            </p>
          </>
        ) : null}
        <Button variant="outline" className="self-start" onClick={() => void create()} disabled={busy}>
          {busy ? <Spinner /> : <KeyRoundIcon />}
          {token ? "Create another token" : "Create token"}
        </Button>
      </div>
    </Panel>
  )
}

function About() {
  const { lights, live } = useLights()
  const [health, setHealth] = React.useState<{ status: string; lights: number; online: number } | null>(null)
  React.useEffect(() => {
    const controller = new AbortController()
    api
      .health(controller.signal)
      .then(setHealth)
      .catch(() => undefined)
    return () => controller.abort()
  }, [])
  const liveText = live === "open" ? "Connected" : live === "connecting" ? "Connecting" : "Not connected"
  return (
    <Panel title="About">
      <div className="flex flex-col gap-3 text-[13px]">
        <p className="text-text-2">
          Smart Lighting controls Wi-Fi light strips directly over the home network. The lights, looks, schedules
          and automations live in the lighting service at home; this app shows and changes them.
        </p>
        <dl className="flex flex-col">
          <div className="flex justify-between gap-4 border-b border-hairline py-2">
            <dt className="text-text-3">Console</dt>
            <dd className="font-data text-foreground">0.1.0</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-hairline py-2">
            <dt className="text-text-3">Service</dt>
            <dd className="text-foreground">{health ? (health.status === "ok" ? "Running" : health.status) : "Checking"}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-hairline py-2">
            <dt className="text-text-3">Lights online</dt>
            <dd className="font-data text-foreground">
              {health ? `${health.online} of ${health.lights}` : `${lights.filter((light) => light.online).length} of ${lights.length}`}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-text-3">Live updates</dt>
            <dd className="text-foreground">{liveText}</dd>
          </div>
        </dl>
      </div>
    </Panel>
  )
}

export function SettingsView() {
  const { scanning, scan } = useScan()
  const { signOut } = useAuth()
  const { lights } = useLights()
  return (
    <>
      <PageHeader title="Settings" />
      <PageBody className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Panel title="Lights" description={`${countLabel(lights.length, "light")} added.`}>
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Button onClick={() => void scan()} disabled={scanning} className="self-start">
                  {scanning ? <Spinner className="text-primary-foreground" /> : <RadarIcon />}
                  {scanning ? "Scanning the network" : "Scan for lights"}
                </Button>
                <p className="text-[12px] text-text-3">
                  Lights answer when LAN Control is turned on for each of them in the vendor app.
                </p>
              </div>
              <AddByAddress />
            </div>
          </Panel>
          <TokenPanel />
        </div>
        <div className="flex flex-col gap-4">
          <Panel title="Account" description="This browser stays signed in until you sign out.">
            <Button variant="outline" onClick={() => void signOut()}>
              <LogOutIcon />
              Sign out
            </Button>
          </Panel>
          <About />
        </div>
      </PageBody>
    </>
  )
}
