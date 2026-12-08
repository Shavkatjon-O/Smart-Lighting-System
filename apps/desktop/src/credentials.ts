import { randomBytes } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

export interface Credentials {
  password: string
  secret: string
}

function valid(value: unknown): value is Credentials {
  if (typeof value !== "object" || value === null) return false
  const { password, secret } = value as Record<string, unknown>
  return typeof password === "string" && password.length >= 16 && typeof secret === "string" && secret.length >= 32
}

function stored(file: string): Credentials | null {
  try {
    const value: unknown = JSON.parse(readFileSync(file, "utf8"))
    return valid(value) ? { password: value.password, secret: value.secret } : null
  } catch {
    return null
  }
}

export function loadCredentials(file: string): Credentials {
  const existing = stored(file)
  if (existing) return existing
  const credentials = {
    password: randomBytes(24).toString("base64url"),
    secret: randomBytes(48).toString("base64url"),
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(credentials), { mode: 0o600 })
  return credentials
}
