import assert from "node:assert/strict"
import { createServer } from "node:net"
import { test } from "node:test"

import { freePort } from "./network.js"

test("the preferred port is used while it is free", async () => {
  const probe = await freePort(0)
  assert.equal(await freePort(probe), probe)
})

test("a busy preferred port falls back to another one", async () => {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  const busy = typeof address === "object" && address ? address.port : 0
  try {
    const port = await freePort(busy)
    assert.notEqual(port, busy)
    assert.ok(port > 0)
  } finally {
    server.close()
  }
})
