export const COOKIE = "sls_session"

export interface SessionCookie {
  value: string
  maxAge: number | null
}

export function sessionCookie(headers: string[]): SessionCookie | null {
  for (const header of headers) {
    const [pair, ...attributes] = header.split(";")
    const split = pair.indexOf("=")
    if (split < 0 || pair.slice(0, split).trim() !== COOKIE) continue
    let maxAge: number | null = null
    for (const attribute of attributes) {
      const [name, value = ""] = attribute.split("=", 2)
      const seconds = Number(value.trim())
      if (name.trim().toLowerCase() === "max-age" && value.trim() !== "" && Number.isFinite(seconds)) maxAge = seconds
    }
    return { value: pair.slice(split + 1).trim(), maxAge }
  }
  return null
}
