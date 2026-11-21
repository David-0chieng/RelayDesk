import "server-only"

import { after } from "next/server"

/**
 * Runs work after the response is sent when we're inside a request (Vercel keeps the function
 * alive for it), or straight away in background jobs where there is no request.
 */
export function defer(task: () => Promise<unknown>) {
  const run = () =>
    task().catch((error) => console.error("[deferred] task failed:", error instanceof Error ? error.stack : error))
  try {
    after(run)
  } catch {
    void run()
  }
}
