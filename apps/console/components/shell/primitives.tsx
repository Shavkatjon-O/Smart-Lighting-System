import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { cn } from "@/lib/utils"

export function Spinner({ className }: { className?: string }) {
  return <Loader2Icon aria-hidden className={cn("size-4 animate-spin text-text-3", className)} />
}

export function StatusDot({ online, className }: { online: boolean; className?: string }) {
  return (
    <span
      role="img"
      aria-label={online ? "Online" : "Offline"}
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        online ? "bg-status-ok" : "bg-status-off",
        className,
      )}
    />
  )
}

export function EmptyState({
  icon,
  title,
  children,
  className,
}: {
  icon?: React.ReactNode
  title: string
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex min-h-56 flex-col items-center justify-center gap-3 px-6 py-10 text-center", className)}>
      {icon ? (
        <div className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-2 [&_svg]:size-5">
          {icon}
        </div>
      ) : null}
      <div className="text-[16px] font-semibold text-foreground">{title}</div>
      {children ? (
        <div className="flex max-w-sm flex-col items-center gap-4 text-[14px] text-text-3">{children}</div>
      ) : null}
    </div>
  )
}

export function LoadingState({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn("flex min-h-40 items-center justify-center gap-2 text-[14px] text-text-3", className)}>
      <Spinner />
      {label}
    </div>
  )
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string
  description?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn("rounded-2xl border border-hairline bg-surface", className)}>
      {title ? (
        <div className="flex items-start gap-3 px-4 pt-4 pb-1">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
            {description ? <p className="text-[13px] text-text-3">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </div>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string
  htmlFor?: string
  hint?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-text-2">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[12px] text-text-3">{hint}</p> : null}
    </div>
  )
}

export function ChoiceChip({
  selected,
  onClick,
  children,
  className,
  disabled,
  style,
  label,
}: {
  selected: boolean
  onClick: () => void
  children: React.ReactNode
  className?: string
  disabled?: boolean
  style?: React.CSSProperties
  label?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      style={style}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[14px] whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40 md:h-8 md:px-3 md:text-[13px]",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input bg-surface text-foreground hover:border-hairline-strong hover:bg-surface-2",
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Swatch({ color, className }: { color: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-4 shrink-0 rounded-full border border-black/10 dark:border-white/15", className)}
      style={{ background: color ?? "transparent" }}
    />
  )
}
