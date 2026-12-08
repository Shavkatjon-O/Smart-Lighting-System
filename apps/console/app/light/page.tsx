import type { Metadata } from "next"
import { Suspense } from "react"

import { LightView } from "@/components/light/light-view"
import { LoadingState } from "@/components/shell/primitives"

export const metadata: Metadata = { title: "Light" }

export default function LightPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading light" className="min-h-dvh" />}>
      <LightView />
    </Suspense>
  )
}
