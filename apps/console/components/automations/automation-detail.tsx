"use client"

import * as React from "react"
import { CopyIcon, FlaskConicalIcon, RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"

import { ActionLine } from "@/components/actions/action-line"
import { CodeBlock } from "@/components/automations/code-block"
import { ConfirmDialog } from "@/components/shell/confirm"
import { Spinner } from "@/components/shell/primitives"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { api, errorMessage, isUnauthorized } from "@/lib/api"
import { copyText } from "@/lib/hooks"
import { automationsResource } from "@/lib/store"
import type { Automation } from "@/lib/types"

function quoted(url: string): string {
  return `"${url}"`
}

export function hookExamples(automation: Automation): { title: string; code: string }[] {
  const url = automation.hook_url
  const names = Object.keys(automation.variants)
  const examples = [{ title: "Run the main action", code: `curl -fsS -X POST ${quoted(url)}` }]
  for (const name of names) {
    examples.push({
      title: `Run the ${name} variant`,
      code: `curl -fsS -X POST ${quoted(`${url}?variant=${encodeURIComponent(name)}`)}`,
    })
  }
  if (names.length > 0) {
    examples.push({
      title: "Choose the variant in a JSON body",
      code: `curl -fsS -X POST -H "Content-Type: application/json" \\\n  -d '{"variant": "${names[0]}"}' \\\n  ${quoted(url)}`,
    })
  }
  if (names.includes("success") && names.includes("failure")) {
    examples.push({
      title: "In a CI script",
      code: [
        "if make test; then",
        `  curl -fsS -X POST ${quoted(`${url}?variant=success`)}`,
        "else",
        `  curl -fsS -X POST ${quoted(`${url}?variant=failure`)}`,
        "  exit 1",
        "fi",
      ].join("\n"),
    })
    examples.push({
      title: "As the last step of a GitHub Actions job",
      code: [
        "- name: Show the result on the lights",
        "  if: always()",
        `  run: curl -fsS -X POST "${url}?variant=` + "${{ job.status == 'success' && 'success' || 'failure' }}" + '"',
      ].join("\n"),
    })
  }
  return examples
}

async function runTest(automation: Automation, variant?: string) {
  try {
    await api.testAutomation(automation.id, variant)
    toast.success(variant ? `Sent the ${variant} variant` : "Sent the main action")
    void automationsResource.load()
  } catch (error) {
    if (!isUnauthorized(error)) toast.error(errorMessage(error))
  }
}

export function AutomationDetail({ automation, onClose }: { automation: Automation | null; onClose: () => void }) {
  const [rotating, setRotating] = React.useState(false)
  const [testing, setTesting] = React.useState<string | null>(null)
  const variants = automation ? Object.entries(automation.variants) : []

  const test = async (variant?: string) => {
    if (!automation) return
    setTesting(variant ?? "")
    await runTest(automation, variant)
    setTesting(null)
  }

  return (
    <>
      <Dialog
        open={automation !== null}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{automation?.name}</DialogTitle>
            <DialogDescription>Call this address from any system that can send an HTTP POST request.</DialogDescription>
          </DialogHeader>
          {automation ? (
            <DialogBody className="flex flex-col gap-6">
              <section className="flex flex-col gap-2">
                <h3 className="text-[13px] font-medium text-text-2">Secret address</h3>
                <div className="flex items-stretch gap-2">
                  <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-hairline bg-surface-2 px-3 py-2.5 font-data text-[12px] whitespace-nowrap text-foreground">
                    {automation.hook_url}
                  </code>
                  <Button variant="outline" size="icon" aria-label="Copy the address" onClick={() => void copyText(automation.hook_url)}>
                    <CopyIcon />
                  </Button>
                </div>
                <p className="text-[12px] text-text-3">
                  Anyone with this address can run the automation. Make a new one if it leaks; the old one stops working.
                  The host part comes from SLS_PUBLIC_URL on the server.
                </p>
                <Button variant="outline" size="sm" className="self-start" onClick={() => setRotating(true)}>
                  <RefreshCwIcon />
                  Make a new address
                </Button>
              </section>
              <section className="flex flex-col gap-2">
                <h3 className="text-[13px] font-medium text-text-2">Test</h3>
                <div className="flex flex-col gap-2 rounded-xl border border-hairline p-3">
                  <div className="flex items-center justify-between gap-3">
                    <ActionLine action={automation.action} className="text-[14px]" />
                    <Button size="sm" variant="secondary" disabled={testing !== null} onClick={() => void test()}>
                      {testing === "" ? <Spinner /> : <FlaskConicalIcon />}
                      Test
                    </Button>
                  </div>
                  {variants.map(([name, action]) => (
                    <div key={name} className="flex items-center justify-between gap-3 border-t border-hairline pt-2">
                      <div className="flex min-w-0 flex-col">
                        <span className="font-data text-[12px] text-text-3">{name}</span>
                        <ActionLine action={action} className="text-[14px]" />
                      </div>
                      <Button size="sm" variant="secondary" disabled={testing !== null} onClick={() => void test(name)}>
                        {testing === name ? <Spinner /> : <FlaskConicalIcon />}
                        Test {name}
                      </Button>
                    </div>
                  ))}
                </div>
                {!automation.enabled ? (
                  <p className="text-[12px] text-danger">The automation is turned off, so calls and tests are refused.</p>
                ) : null}
              </section>
              <section className="flex flex-col gap-3">
                <h3 className="text-[13px] font-medium text-text-2">Examples</h3>
                {hookExamples(automation).map((example) => (
                  <CodeBlock key={example.title} title={example.title} code={example.code} />
                ))}
              </section>
            </DialogBody>
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={rotating}
        onOpenChange={setRotating}
        title="Make a new address?"
        description="The current address stops working at once. Update every system that calls it."
        confirm="Make new address"
        onConfirm={async () => {
          if (!automation) return true
          try {
            const saved = await api.rotateAutomation(automation.id)
            automationsResource.update((items) => (items ?? []).map((item) => (item.id === saved.id ? saved : item)))
            toast.success("New address ready")
            return true
          } catch (error) {
            if (!isUnauthorized(error)) toast.error(errorMessage(error))
            return false
          }
        }}
      />
    </>
  )
}
