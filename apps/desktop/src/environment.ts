import { join } from "node:path"

export interface ServiceOptions {
  port: number
  data: string
  console: string
  password: string
  secret: string
  timezone: string | null
}

const ZONE = /^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)*$/

export function systemTimezone(): string | null {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return zone && ZONE.test(zone) ? zone : null
}

export function databaseUrl(data: string): string {
  return `sqlite+aiosqlite:///${join(data, "lighting.db").replaceAll("\\", "/")}`
}

export function serviceEnvironment(inherited: NodeJS.ProcessEnv, options: ServiceOptions): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(inherited)) {
    const name = key.toUpperCase()
    if (!name.startsWith("SLS_") && !name.startsWith("PYTHON")) environment[key] = value
  }
  return {
    ...environment,
    PYTHONUNBUFFERED: "1",
    PYTHONUTF8: "1",
    SLS_BIND: "127.0.0.1",
    SLS_PORT: String(options.port),
    SLS_PUBLIC_URL: `http://127.0.0.1:${options.port}`,
    SLS_ADMIN_PASSWORD: options.password,
    SLS_SECRET_KEY: options.secret,
    SLS_DATABASE_URL: databaseUrl(options.data),
    SLS_CONSOLE_DIR: options.console,
    ...(options.timezone ? { SLS_TIMEZONE: options.timezone } : {}),
  }
}
