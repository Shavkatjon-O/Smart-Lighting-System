import type { Metadata, Viewport } from "next"
import { GeistMono } from "geist/font/mono"
import { GeistSans } from "geist/font/sans"

import { AppShell } from "@/components/shell/app-shell"
import { AuthGate } from "@/components/shell/auth-gate"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"

import "./globals.css"

export const metadata: Metadata = {
  title: {
    default: "Smart Lighting",
    template: "%s - Smart Lighting",
  },
  description: "Control the light strips at home.",
  applicationName: "Smart Lighting",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Smart Lighting",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false, email: false, address: false },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" },
  ],
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}>
        <TooltipProvider>
          <AuthGate>
            <AppShell>{children}</AppShell>
          </AuthGate>
        </TooltipProvider>
        <Toaster position="top-center" offset={{ top: 16 }} mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }} />
      </body>
    </html>
  )
}
