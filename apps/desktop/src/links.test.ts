import assert from "node:assert/strict"
import { test } from "node:test"

import { opensOutside, sameOrigin } from "./links.js"

test("only the service origin stays in the window", () => {
  assert.ok(sameOrigin("http://127.0.0.1:8761/light/?id=3", "http://127.0.0.1:8761"))
  assert.ok(!sameOrigin("http://127.0.0.1:8760/", "http://127.0.0.1:8761"))
  assert.ok(!sameOrigin("not a url", "http://127.0.0.1:8761"))
})

test("web and mail links open outside, other schemes nowhere", () => {
  assert.ok(opensOutside("https://example.com/docs"))
  assert.ok(opensOutside("mailto:someone@example.com"))
  assert.ok(!opensOutside("file:///etc/passwd"))
  assert.ok(!opensOutside("javascript:alert(1)"))
})
