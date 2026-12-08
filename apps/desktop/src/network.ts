import { createServer } from "node:net"

function bind(port: number, host: string): Promise<number | null> {
  return new Promise((resolve) => {
    const server = createServer()
    server.once("error", () => resolve(null))
    server.listen(port, host, () => {
      const address = server.address()
      const bound = typeof address === "object" && address ? address.port : null
      server.close(() => resolve(bound))
    })
  })
}

export async function freePort(preferred: number, host = "127.0.0.1"): Promise<number> {
  const port = (await bind(preferred, host)) ?? (await bind(0, host))
  if (port === null) throw new Error(`no free port on ${host}`)
  return port
}
