import { cssGradient } from "@/lib/color"
import { actionColors } from "@/lib/format"
import type { Action } from "@/lib/types"
import { cn } from "@/lib/utils"

export function ActionSwatch({ action, className }: { action: Action; className?: string }) {
  const colors = actionColors(action)
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-6 shrink-0 rounded-full border border-black/10 dark:border-white/15",
        colors.length === 0 && "bg-surface-3",
        className,
      )}
      style={colors.length > 0 ? { background: cssGradient(colors, "135deg") } : undefined}
    />
  )
}
