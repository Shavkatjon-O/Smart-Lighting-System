import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { freePort } from "./network.js"
import { rotate, Service } from "./service.js"

const FAKE = `
const http = require("node:http")
const port = Number(process.env.SLS_PORT)
if (process.env.FAKE_CRASH) process.exit(3)
const server = http.createServer((request, response) => {
  response.setHeader("content-type", "application/json")
  response.end(JSON.stringify({ status: "ok" }))
})
setTimeout(() => server.listen(port, "127.0.0.1", () => console.log("listening")), 200)
process.stdin.on("data", () => undefined)
process.stdin.on("end", () => {
  console.log("pipe closed")
  server.close(() => process.exit(0))
})
`

async function launch(crash = false) {
  const folder = mkdtempSync(join(tmpdir(), "sls-"))
  const script = join(folder, "fake.cjs")
  writeFileSync(script, FAKE)
  const port = await freePort(0)
  return {
    origin: `http://127.0.0.1:${port}`,
    log: join(folder, "logs", "service.log"),
    launch: {
      executable: process.execPath,
      args: [script],
      cwd: join(folder, "data"),
      log: join(folder, "logs", "service.log"),
      env: { ...process.env, SLS_PORT: String(port), ...(crash ? { FAKE_CRASH: "1" } : {}) },
    },
  }
}

test("the service starts, answers and stops when its pipe closes", async () => {
  const fake = await launch()
  const service = new Service()
  const exits: Array<number | null> = []
  service.onExit = (code) => exits.push(code)
  service.start(fake.launch)
  await service.ready(fake.origin, 10_000)
  assert.ok(service.running)
  await service.stop()
  assert.ok(!service.running)
  assert.deepEqual(exits, [])
  const log = readFileSync(fake.log, "utf8")
  assert.match(log, /listening/)
  assert.match(log, /pipe closed/)
  assert.match(log, /stopped with code 0/)
})

test("a service that dies is reported", async () => {
  const fake = await launch(true)
  const service = new Service()
  const exited = new Promise<number | null>((resolve) => {
    service.onExit = resolve
  })
  service.start(fake.launch)
  await assert.rejects(service.ready(fake.origin, 10_000), /stopped while it was starting/)
  assert.equal(await exited, 3)
})

test("a missing executable fails the start", async () => {
  const fake = await launch()
  const service = new Service()
  service.start({ ...fake.launch, executable: join(fake.launch.cwd, "missing") })
  await assert.rejects(service.ready(fake.origin, 5_000), /stopped while it was starting/)
})

test("a large log is rotated", () => {
  const file = join(mkdtempSync(join(tmpdir(), "sls-")), "service.log")
  writeFileSync(file, "x".repeat(64))
  rotate(file, 32)
  assert.equal(readFileSync(`${file}.1`, "utf8").length, 64)
})
