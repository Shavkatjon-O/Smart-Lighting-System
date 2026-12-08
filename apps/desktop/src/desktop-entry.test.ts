import assert from "node:assert/strict"
import { test } from "node:test"

import { desktopEntry } from "./desktop-entry.js"

test("the login entry quotes a path with spaces", () => {
  const entry = desktopEntry(["/opt/Smart Lighting System/smart-lighting-system", "--hidden"])
  assert.match(entry, /^\[Desktop Entry\]\n/)
  assert.match(entry, /\nExec="\/opt\/Smart Lighting System\/smart-lighting-system" --hidden\n/)
  assert.match(desktopEntry(['/tmp/a"$b', "--hidden"]), /\nExec="\/tmp\/a\\"\\\$b" --hidden\n/)
})
