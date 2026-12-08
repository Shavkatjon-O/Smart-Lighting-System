"use client"

import { CopyIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/hooks"

export function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-hairline">
      <div className="flex items-center justify-between gap-2 border-b border-hairline bg-surface-2 py-1 pr-1 pl-3">
        <span className="text-[12px] font-medium text-text-2">{title}</span>
        <Button type="button" variant="ghost" size="xs" onClick={() => void copyText(code)}>
          <CopyIcon />
          Copy
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 font-data text-[12px] leading-relaxed whitespace-pre text-foreground">{code}</pre>
    </div>
  )
}
