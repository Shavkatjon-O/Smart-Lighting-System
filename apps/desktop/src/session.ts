import type { Session } from "electron"

import { COOKIE, sessionCookie } from "./cookies.js"

export async function signIn(target: Session, origin: string, password: string): Promise<void> {
  const response = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  })
  if (!response.ok) throw new Error(`signing in to the lighting service failed with status ${response.status}`)
  const cookie = sessionCookie(response.headers.getSetCookie())
  if (!cookie) throw new Error("the lighting service sent no session cookie")
  await target.cookies.set({
    url: origin,
    name: COOKIE,
    value: cookie.value,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    expirationDate: cookie.maxAge === null ? undefined : Math.floor(Date.now() / 1000) + cookie.maxAge,
  })
}

export function onSignOut(target: Session, handler: () => void): void {
  target.cookies.on("changed", (_event, cookie, cause, removed) => {
    if (cookie.name === COOKIE && removed && cause !== "overwrite") handler()
  })
}

export function trustOrigin(target: Session, origin: () => string | null, same: (url: string, origin: string) => boolean) {
  target.setPermissionRequestHandler((_contents, _permission, callback, details) => {
    const current = origin()
    callback(current !== null && same(details.requestingUrl, current))
  })
  target.setPermissionCheckHandler((_contents, _permission, requestingOrigin) => {
    const current = origin()
    return current !== null && same(requestingOrigin, current)
  })
}
