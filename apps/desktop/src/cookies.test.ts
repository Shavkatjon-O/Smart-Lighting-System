import assert from "node:assert/strict"
import { test } from "node:test"

import { sessionCookie } from "./cookies.js"

test("the session cookie is read from the login answer", () => {
  assert.deepEqual(
    sessionCookie(["other=1; Path=/", "sls_session=a.b.c; HttpOnly; Max-Age=2592000; Path=/; SameSite=lax"]),
    { value: "a.b.c", maxAge: 2592000 },
  )
  assert.deepEqual(sessionCookie(["sls_session=token; Path=/"]), { value: "token", maxAge: null })
  assert.equal(sessionCookie(["other=1"]), null)
  assert.equal(sessionCookie([]), null)
})
