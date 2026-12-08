import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-[14px] font-medium whitespace-nowrap transition-colors outline-none select-none disabled:pointer-events-none disabled:opacity-50 md:text-[13px] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/85 active:bg-primary/75",
        outline:
          "border border-input bg-surface text-foreground hover:border-hairline-strong hover:bg-surface-2 active:bg-surface-3",
        secondary: "bg-surface-2 text-foreground hover:bg-surface-3 active:bg-surface-3",
        ghost: "text-text-2 hover:bg-surface-2 hover:text-foreground active:bg-surface-3",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/85",
        link: "h-auto px-0 text-foreground underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 md:h-9 md:px-3.5",
        sm: "h-9 px-3 md:h-8 md:px-2.5",
        xs: "h-7 gap-1.5 px-2 text-[12px] md:text-[12px] [&_svg:not([class*='size-'])]:size-3.5",
        icon: "size-10 md:size-9",
        "icon-sm": "size-9 md:size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
