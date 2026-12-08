import type { AutomationBody } from "@/lib/types"

export const AUTOMATION_TEMPLATES: { key: string; title: string; description: string; body: AutomationBody }[] = [
  {
    key: "ci",
    title: "CI result",
    description: "Green flashes when a build passes, red when it fails",
    body: {
      name: "CI result",
      enabled: true,
      light_ids: [],
      action: { kind: "flash", color: "#ffb000", times: 2, period: 0.6 },
      variants: {
        success: { kind: "flash", color: "#00d26a", times: 3, period: 0.6 },
        failure: { kind: "flash", color: "#ff2a1a", times: 5, period: 0.5 },
      },
      restore_after: null,
    },
  },
  {
    key: "doorbell",
    title: "Doorbell or camera alert",
    description: "Three white flashes when someone is at the door",
    body: {
      name: "Doorbell",
      enabled: true,
      light_ids: [],
      action: { kind: "flash", color: "#ffffff", times: 3, period: 0.6 },
      variants: {},
      restore_after: null,
    },
  },
  {
    key: "meeting",
    title: "Meeting",
    description: "Red while you are busy, back to normal after an hour",
    body: {
      name: "Meeting",
      enabled: true,
      light_ids: [],
      action: { kind: "color", color: "#ff2a1a", brightness: 60 },
      variants: {},
      restore_after: 3600,
    },
  },
]

export const BLANK_AUTOMATION: AutomationBody = {
  name: "",
  enabled: true,
  light_ids: [],
  action: { kind: "flash", color: "#ffffff", times: 3, period: 0.6 },
  variants: {},
  restore_after: null,
}
