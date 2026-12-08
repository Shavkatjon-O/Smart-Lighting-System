"use client"

import Link from "next/link"
import { PlusIcon } from "lucide-react"

import { ActionSwatch } from "@/components/looks/look-swatch"
import { applyLook, looksResource } from "@/lib/store"

export function LookChips() {
  const { data: looks } = looksResource.use()
  if (!looks) return null
  return (
    <section aria-label="Looks" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-foreground">Looks</h2>
        <Link href="/looks/" className="text-[13px] text-text-3 hover:text-foreground">
          Manage
        </Link>
      </div>
      {looks.length === 0 ? (
        <Link
          href="/looks/"
          className="flex items-center gap-2 rounded-2xl border border-dashed border-input px-4 py-3 text-[14px] text-text-3 transition-colors hover:text-foreground"
        >
          <PlusIcon className="size-4" aria-hidden />
          Save a look from any light to switch the whole home in one tap
        </Link>
      ) : (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {looks.map((look) => (
            <button
              key={look.id}
              type="button"
              onClick={() => void applyLook(look, [])}
              className="inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full border border-hairline bg-surface pr-4 pl-2 text-[14px] text-foreground transition-colors hover:border-hairline-strong hover:bg-surface-2 active:bg-surface-3 md:h-10"
            >
              <ActionSwatch action={look.action} className="size-7" />
              {look.name}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
