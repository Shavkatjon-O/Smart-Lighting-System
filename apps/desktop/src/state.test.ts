import assert from "node:assert/strict"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { loadState, saveState } from "./state.js"

test("window state survives a restart", () => {
  const file = join(mkdtempSync(join(tmpdir(), "sls-")), "window.json")
  const state = { bounds: { x: 10, y: 20, width: 1280, height: 820 }, maximized: true, trayNoticeShown: true }
  saveState(file, state)
  assert.deepEqual(loadState(file), state)
})

test("missing or broken state gives the defaults", () => {
  const folder = mkdtempSync(join(tmpdir(), "sls-"))
  assert.deepEqual(loadState(join(folder, "none.json")), { bounds: null, maximized: false, trayNoticeShown: false })
  const file = join(folder, "window.json")
  writeFileSync(file, JSON.stringify({ bounds: { x: 0, y: 0, width: 50, height: "tall" } }))
  assert.equal(loadState(file).bounds, null)
})
