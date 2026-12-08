"use client"

import * as React from "react"

import { Input } from "@/components/ui/input"
import { normalizeHex } from "@/lib/color"
import { cn } from "@/lib/utils"

export function HexInput({
  value,
  onCommit,
  className,
  id,
  label = "Hex color",
}: {
  value: string
  onCommit: (hex: string) => void
  className?: string
  id?: string
  label?: string
}) {
  const [editing, setEditing] = React.useState<string | null>(null)
  const text = editing ?? value
  const valid = normalizeHex(text) !== null

  const commit = () => {
    const hex = normalizeHex(editing ?? "")
    if (hex && hex !== value) onCommit(hex)
    setEditing(null)
  }

  return (
    <Input
      id={id}
      aria-label={label}
      value={text}
      spellCheck={false}
      autoCapitalize="none"
      autoCorrect="off"
      maxLength={7}
      aria-invalid={!valid}
      onFocus={() => setEditing(value)}
      onChange={(event) => setEditing(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          commit()
          event.currentTarget.blur()
        }
      }}
      className={cn("font-data uppercase", className)}
    />
  )
}
