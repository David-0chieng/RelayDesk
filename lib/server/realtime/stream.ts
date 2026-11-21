import "server-only"

import { hub, type StoredEvent } from "./hub"

/** Vercel functions stop at 300 s by default; close a little earlier and let EventSource reconnect. */
const STREAM_LIFETIME_MS = 280_000
const HEARTBEAT_MS = 20_000

const encoder = new TextEncoder()

export function sseHeaders() {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    // Tell nginx-style proxies not to buffer the stream.
    "X-Accel-Buffering": "no",
  }
}

export function startCursor(request: Request): number | null {
  const fromHeader = request.headers.get("last-event-id")
  const fromQuery = new URL(request.url).searchParams.get("after")
  const value = Number(fromHeader ?? fromQuery)
  return Number.isFinite(value) && value >= 0 && (fromHeader ?? fromQuery) !== null ? value : null
}

/**
 * Streams events for one workspace as Server-Sent Events until the client disconnects or the
 * stream reaches its lifetime. `tick` runs every heartbeat (presence updates and the like).
 */
export function eventStream(options: {
  request: Request
  workspaceId: string
  cursor: number
  accepts: (event: StoredEvent) => boolean
  transform?: (event: StoredEvent) => { type: string; data: unknown } | null
  tick?: () => Promise<void> | void
  hello?: Record<string, unknown>
}) {
  let cleanup = () => {}

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const write = (text: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(text))
        } catch {
          close()
        }
      }

      const unsubscribe = hub().subscribe({
        workspaceId: options.workspaceId,
        cursor: options.cursor,
        accepts: options.accepts,
        deliver(event) {
          const shaped = options.transform ? options.transform(event) : { type: event.type, data: event.payload }
          if (!shaped) {
            // Still move the client's resume point forward.
            write(`id: ${event.id}\n\n`)
            return
          }
          write(`id: ${event.id}\nevent: ${shaped.type}\ndata: ${JSON.stringify(shaped.data)}\n\n`)
        },
      })

      const heartbeat = setInterval(() => {
        write(`: ping\n\n`)
        void Promise.resolve(options.tick?.()).catch(() => {})
      }, HEARTBEAT_MS)
      const lifetime = setTimeout(() => close(), STREAM_LIFETIME_MS)

      function close() {
        if (closed) return
        closed = true
        clearInterval(heartbeat)
        clearTimeout(lifetime)
        unsubscribe()
        try {
          controller.close()
        } catch {}
      }
      cleanup = close
      options.request.signal.addEventListener("abort", close)

      write(`retry: 1500\n`)
      write(`event: ready\ndata: ${JSON.stringify({ cursor: options.cursor, ...options.hello })}\n\n`)
      void Promise.resolve(options.tick?.()).catch(() => {})
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(stream, { headers: sseHeaders() })
}
