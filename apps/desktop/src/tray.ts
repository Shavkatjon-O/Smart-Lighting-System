import { Menu, nativeImage, Tray } from "electron"

export interface TrayActions {
  open: () => void
  quit: () => void
  startsAtLogin: () => boolean
  setStartAtLogin: (on: boolean) => void
}

export function createTray(icon: string, actions: TrayActions): Tray {
  const tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 24, height: 24 }))
  const menu = (): Menu =>
    Menu.buildFromTemplate([
      { label: "Open Smart Lighting System", click: actions.open },
      {
        label: "Start at login",
        type: "checkbox",
        checked: actions.startsAtLogin(),
        click: (item) => {
          actions.setStartAtLogin(item.checked)
          tray.setContextMenu(menu())
        },
      },
      { type: "separator" },
      { label: "Quit", click: actions.quit },
    ])
  tray.setToolTip("Smart Lighting System")
  tray.setContextMenu(menu())
  tray.on("click", actions.open)
  return tray
}
