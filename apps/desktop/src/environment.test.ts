import assert from "node:assert/strict"
import { test } from "node:test"

import { databaseUrl, serviceEnvironment, systemTimezone } from "./environment.js"

const options = {
  port: 8761,
  data: "/home/someone/.config/Smart Lighting System",
  console: "/opt/Smart Lighting System/resources/console",
  password: "password-for-the-test",
  secret: "secret-for-the-test",
  timezone: "Asia/Tashkent",
}

test("the database lives in the data folder with forward slashes", () => {
  assert.equal(
    databaseUrl("/home/someone/.config/Smart Lighting System"),
    "sqlite+aiosqlite:////home/someone/.config/Smart Lighting System/lighting.db",
  )
  assert.equal(
    databaseUrl("C:\\Users\\someone\\AppData\\Roaming\\Smart Lighting System"),
    "sqlite+aiosqlite:///C:/Users/someone/AppData/Roaming/Smart Lighting System/lighting.db",
  )
})

test("the service listens on loopback with the shell's settings only", () => {
  const environment = serviceEnvironment(
    { PATH: "/usr/bin", SLS_BIND: "0.0.0.0", sls_port: "1", PYTHONPATH: "/elsewhere", SystemRoot: "C:\\Windows" },
    options,
  )
  assert.equal(environment.PATH, "/usr/bin")
  assert.equal(environment.SystemRoot, "C:\\Windows")
  assert.equal(environment.sls_port, undefined)
  assert.equal(environment.PYTHONPATH, undefined)
  assert.equal(environment.SLS_BIND, "127.0.0.1")
  assert.equal(environment.SLS_PORT, "8761")
  assert.equal(environment.SLS_PUBLIC_URL, "http://127.0.0.1:8761")
  assert.equal(environment.SLS_ADMIN_PASSWORD, options.password)
  assert.equal(environment.SLS_SECRET_KEY, options.secret)
  assert.equal(environment.SLS_CONSOLE_DIR, options.console)
  assert.equal(environment.SLS_TIMEZONE, "Asia/Tashkent")
})

test("an unknown time zone is left to the service default", () => {
  assert.equal(serviceEnvironment({}, { ...options, timezone: null }).SLS_TIMEZONE, undefined)
  const zone = systemTimezone()
  assert.ok(zone === null || /^[A-Za-z]/.test(zone))
})
