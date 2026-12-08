import { spawn, type ChildProcess } from "node:child_process"
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, type WriteStream } from "node:fs"
import { dirname } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

export interface Launch {
  executable: string
  args: string[]
  cwd: string
  env: NodeJS.ProcessEnv
  log: string
}

const LOG_LIMIT = 5 * 1024 * 1024

export function rotate(file: string, limit = LOG_LIMIT): void {
  if (existsSync(file) && statSync(file).size > limit) renameSync(file, `${file}.1`)
}

export class Service {
  onExit: ((code: number | null) => void) | null = null
  private child: ChildProcess | null = null
  private exit: Promise<number | null> = Promise.resolve(null)
  private stopping = false

  get running(): boolean {
    return this.child !== null
  }

  start(launch: Launch): void {
    if (this.child) throw new Error("the lighting service is already running")
    mkdirSync(dirname(launch.log), { recursive: true })
    mkdirSync(launch.cwd, { recursive: true })
    rotate(launch.log)
    const log: WriteStream = createWriteStream(launch.log, { flags: "a" })
    log.write(`${new Date().toISOString()} starting ${launch.executable}\n`)
    const child = spawn(launch.executable, launch.args, {
      cwd: launch.cwd,
      env: launch.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    })
    child.stdin?.on("error", () => undefined)
    child.stdout?.pipe(log, { end: false })
    child.stderr?.pipe(log, { end: false })
    this.child = child
    this.exit = new Promise((resolve) => {
      child.once("error", (error) => {
        log.write(`${error.message}\n`)
        resolve(null)
      })
      child.once("exit", (code) => resolve(code))
    })
    void this.exit.then((code) => {
      log.end(`${new Date().toISOString()} stopped with code ${code}\n`)
      if (this.child === child) this.child = null
      if (!this.stopping) this.onExit?.(code)
    })
  }

  async ready(origin: string, timeout: number): Promise<void> {
    let exited = false
    void this.exit.then(() => {
      exited = true
    })
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      if (exited || !this.child) throw new Error("the lighting service stopped while it was starting")
      const healthy = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1000) }).then(
        (response) => response.ok,
        () => false,
      )
      if (healthy) return
      await delay(250)
    }
    throw new Error("the lighting service did not start in time")
  }

  async stop(timeout = 8000): Promise<void> {
    const child = this.child
    if (!child) return
    this.stopping = true
    try {
      child.stdin?.end()
      const finished = await Promise.race([this.exit.then(() => true), delay(timeout).then(() => false)])
      if (!finished) {
        child.kill()
        await this.exit
      }
    } finally {
      this.stopping = false
    }
  }
}
