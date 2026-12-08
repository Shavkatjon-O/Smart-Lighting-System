import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-input bg-surface px-3 text-[16px] text-foreground transition-colors outline-none placeholder:text-text-3 hover:border-hairline-strong focus-visible:border-hairline-strong disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-status-err md:h-9 md:text-[13px]",
        className,
      )}
      {...props}
    />
  )
}

export { Input }
