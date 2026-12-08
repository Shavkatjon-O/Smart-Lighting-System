"use client"

import { ScreenShareIcon, ScreenShareOffIcon } from "lucide-react"

import { Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import { countLabel } from "@/lib/format"
import { startShare, stopShare, useShare, useShareSupport, type ShareSnapshot } from "@/lib/share"

function rateLabel(rate: number): string {
  if (rate <= 0) return ""
  return rate === 1 ? " about once a second" : ` about ${rate} times a second`
}

function statusLine(share: ShareSnapshot): string {
  switch (share.phase) {
    case "connecting":
      return "Connecting to the lighting service"
    case "standby":
      return "Shared and standing by. Pictures go out while screen sync is on and this is the newest source."
    case "sending":
      return share.width > 0
        ? `Sending a ${share.width} x ${share.height} picture${rateLabel(share.rate)}, ${countLabel(share.sent, "frame")} so far`
        : "Waiting for the first picture from the shared screen"
    default:
      return ""
  }
}

function VisibilityNote({ background }: { background: boolean }) {
  return (
    <p className="text-[12px] text-text-3">
      {background
        ? "Sharing keeps going while this tab is in the background, for example when a movie plays in another tab or window."
        : "In this browser, keep this tab visible while sharing. A hidden tab slows the picture down to about one frame a second."}
    </p>
  )
}

export function ShareControls() {
  const support = useShareSupport()
  const share = useShare()
  if (!support) return null
  if (!support.available) {
    return (
      <p className="text-[13px] text-text-3">
        {support.secure
          ? "This browser cannot share its screen. Use a desktop browser, or the screen agent on the computer."
          : "Browsers share a screen only from a secure address. Open the console over HTTPS, or at localhost on the computer that runs the lighting service, or use the screen agent."}
      </p>
    )
  }
  const active = share.phase === "connecting" || share.phase === "standby" || share.phase === "sending"
  if (active) {
    return (
      <div className="flex flex-col gap-3 rounded-xl bg-surface-2 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-[14px] font-medium text-foreground">
              {share.phase === "connecting" ? <Spinner /> : <ScreenShareIcon aria-hidden className="size-4 shrink-0" />}
              <span className="truncate">Sharing as {share.name}</span>
            </span>
            <span className="text-[13px] text-text-2" aria-live="polite">
              {statusLine(share)}
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={stopShare} className="shrink-0">
            <ScreenShareOffIcon />
            Stop sharing
          </Button>
        </div>
        <VisibilityNote background={share.background} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" className="self-start" disabled={share.phase === "picking"} onClick={() => void startShare()}>
        {share.phase === "picking" ? <Spinner /> : <ScreenShareIcon />}
        {share.phase === "picking" ? "Choose what to share" : "Share this screen"}
      </Button>
      {share.phase === "error" && share.error ? (
        <p className="text-[12px] text-danger" role="alert">
          {share.error}
        </p>
      ) : null}
      <VisibilityNote background={support.background} />
    </div>
  )
}
