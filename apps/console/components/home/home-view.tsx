"use client"

import * as React from "react"
import Link from "next/link"
import { CircleAlertIcon, LightbulbIcon, RadarIcon } from "lucide-react"

import { GroupBar } from "@/components/lights/group-bar"
import { LightCard } from "@/components/lights/light-card"
import { useScan } from "@/components/lights/use-scan"
import { LookChips } from "@/components/home/look-chips"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { EmptyState, LoadingState, Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { loadLights, useLights } from "@/lib/store"

function summary(total: number, on: number, offline: number): string {
  if (total === 0) return "No lights yet"
  const parts = [`${on} of ${total} on`]
  if (offline > 0) parts.push(`${offline} offline`)
  return parts.join(", ")
}

export function HomeView() {
  const { lights, loaded, error } = useLights()
  const { scanning, scan } = useScan()
  const [showHidden, setShowHidden] = React.useState(false)
  const visible = lights.filter((light) => !light.hidden)
  const hidden = lights.filter((light) => light.hidden)
  const on = visible.filter((light) => light.online && light.state.on).length
  const offline = visible.filter((light) => !light.online).length

  const scanButton = (
    <Button variant="outline" size="sm" onClick={() => void scan()} disabled={scanning}>
      {scanning ? <Spinner /> : <RadarIcon />}
      {scanning ? "Scanning" : "Scan"}
    </Button>
  )

  return (
    <>
      <PageHeader title="Home" subtitle={loaded ? summary(visible.length, on, offline) : undefined} actions={scanButton} />
      <PageBody className="flex flex-col gap-6">
        {!loaded ? (
          <LoadingState label="Loading lights" />
        ) : error && lights.length === 0 ? (
          <EmptyState icon={<CircleAlertIcon />} title="Could not load the lights">
            <span>{error}</span>
            <Button variant="outline" onClick={() => void loadLights()}>
              Try again
            </Button>
          </EmptyState>
        ) : lights.length === 0 ? (
          <EmptyState icon={<LightbulbIcon />} title="No lights yet">
            <span>Scan the home network for lights with LAN Control turned on in the vendor app.</span>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => void scan()} disabled={scanning}>
                {scanning ? <Spinner className="text-primary-foreground" /> : <RadarIcon />}
                {scanning ? "Scanning" : "Scan for lights"}
              </Button>
              <Button variant="outline" asChild>
                <Link href="/settings/">Add by address</Link>
              </Button>
            </div>
          </EmptyState>
        ) : (
          <>
            <GroupBar disabled={visible.length === 0} />
            <LookChips />
            <section aria-label="Lights" className="flex flex-col gap-2.5">
              <h2 className="text-[15px] font-semibold text-foreground">Lights</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((light) => (
                  <LightCard key={light.id} light={light} />
                ))}
              </div>
              {hidden.length > 0 ? (
                <div className="flex flex-col gap-3 pt-2">
                  <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowHidden((value) => !value)}>
                    {showHidden ? "Hide hidden lights" : `Show hidden lights (${hidden.length})`}
                  </Button>
                  {showHidden ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {hidden.map((light) => (
                        <LightCard key={light.id} light={light} />
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          </>
        )}
      </PageBody>
    </>
  )
}
