import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { loadCredentials } from "./credentials.js"

test("credentials are created once and kept private", () => {
  const file = join(mkdtempSync(join(tmpdir(), "sls-")), "data", "credentials.json")
  const first = loadCredentials(file)
  assert.ok(first.password.length >= 32 && first.secret.length >= 64)
  assert.deepEqual(loadCredentials(file), first)
  if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600)
})

test("damaged credentials are replaced", () => {
  const file = join(mkdtempSync(join(tmpdir(), "sls-")), "credentials.json")
  writeFileSync(file, "{not json")
  const created = loadCredentials(file)
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), created)
  writeFileSync(file, JSON.stringify({ password: "short", secret: "x" }))
  assert.notEqual(loadCredentials(file).password, "short")
})
