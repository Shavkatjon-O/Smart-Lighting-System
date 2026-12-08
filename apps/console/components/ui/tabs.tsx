"use client"

import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col", className)} {...props} />
}

function TabsList({ className, onPointerDown, onKeyDown, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  const [pointer, setPointer] = React.useState(false)
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-pointer={pointer ? "true" : undefined}
      className={cn("no-scrollbar flex items-center gap-1 overflow-x-auto", className)}
      onPointerDown={(event) => {
        onPointerDown?.(event)
        setPointer(true)
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        setPointer(false)
      }}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap text-text-2 transition-colors outline-none hover:text-foreground in-data-[pointer=true]:focus-visible:shadow-none disabled:pointer-events-none disabled:opacity-40 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:h-8 md:text-[13px] [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("outline-none", className)} {...props} />
}

export { Tabs, TabsContent, TabsList, TabsTrigger }
