import type { Metadata } from "next"

import { LooksView } from "@/components/looks/looks-view"

export const metadata: Metadata = { title: "Looks" }

export default function LooksPage() {
  return <LooksView />
}
