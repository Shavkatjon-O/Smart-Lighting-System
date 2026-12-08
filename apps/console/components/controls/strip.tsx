import { cn } from "@/lib/utils"

export function Strip({
  colors,
  className,
  dim = false,
  rounded = true,
}: {
  colors: string[]
  className?: string
  dim?: boolean
  rounded?: boolean
}) {
  const cells = colors.length > 0 ? colors : ["transparent"]
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-2 w-full gap-[2px] overflow-hidden",
        rounded && "rounded-full",
        colors.length === 0 && "bg-surface-3",
        dim && "opacity-30 saturate-50",
        className,
      )}
    >
      {cells.map((color, index) => (
        <span key={index} className="h-full min-w-0 flex-1" style={{ background: color }} />
      ))}
    </div>
  )
}
