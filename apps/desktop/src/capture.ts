import { desktopCapturer, screen, type Session } from "electron"

export function allowScreenCapture(target: Session): void {
  target.setDisplayMediaRequestHandler(
    (_request, callback) => {
      desktopCapturer
        .getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } })
        .then((sources) => {
          const primary = String(screen.getPrimaryDisplay().id)
          const source = sources.find((item) => item.display_id === primary) ?? sources[0]
          callback(source ? { video: source } : {})
        })
        .catch(() => callback({}))
    },
    { useSystemPicker: true },
  )
}
