import { cn } from "@/lib/utils"

const SEGMENTS = ["#ff6a3d", "#ffb347", "#ffe7c2", "#7fd1c7", "#4c8dff"]

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-[#141415] dark:ring-1 dark:ring-white/10",
        className,
      )}
    >
      <span className="flex h-1.5 w-5 gap-px overflow-hidden rounded-full">
        {SEGMENTS.map((color) => (
          <span key={color} className="h-full flex-1" style={{ background: color }} />
        ))}
      </span>
    </span>
  )
}
