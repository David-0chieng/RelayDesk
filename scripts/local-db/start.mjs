// Runs the local Postgres on its own (`npm run db:local`). `npm run dev` starts it for you,
// so you only need this to keep the database up without the web server. Stop with Ctrl+C.
import { startLocalPostgres } from "./server.mjs"

const port = Number(process.env.LOCAL_PG_PORT ?? 54329)
const server = await startLocalPostgres({ port })
console.log(`Postgres is running. Put this in .env.local:\nDATABASE_URL=postgres://postgres:postgres@localhost:${port}/relaydesk`)

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  await server.stop()
  process.exit(0)
}
process.on("SIGINT", stop)
process.on("SIGTERM", stop)
setInterval(() => {}, 1 << 30)
