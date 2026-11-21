// A real Postgres server for local development, no Docker needed. The embedded-postgres package
// downloads the Postgres binaries on first install; data lives in .data/postgres so it survives
// restarts. Used by `npm run dev` (scripts/dev.mjs) and `npm run db:local` (start.mjs).
import EmbeddedPostgres from "embedded-postgres"
import { existsSync, readdirSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, "../..")
const dataDir = path.join(root, ".data", "postgres")
const databases = ["relaydesk", "relaydesk_test"]

/** Starts Postgres on `port`, creating the cluster and databases the first time. */
export async function startLocalPostgres({ port }) {
  // npm 11 skips dependency install scripts unless approved. The platform package's
  // only script recreates library symlinks, so run it here (it's idempotent).
  const platformRoot = path.join(here, "node_modules", "@embedded-postgres")
  for (const name of existsSync(platformRoot) ? readdirSync(platformRoot) : []) {
    const script = path.join(platformRoot, name, "scripts", "hydrate-symlinks.js")
    if (existsSync(script)) await (await import(pathToFileURL(script).href)).hydrateSymlinks?.()
  }

  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: true,
    onLog: () => {},
    onError: (message) => {
      const text = String(message ?? "").trim()
      if (text) console.error(`[postgres] ${text}`)
    },
  })

  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    console.log("Creating a new local database cluster in .data/postgres …")
    await server.initialise()
  }
  await server.start()

  const client = server.getPgClient()
  await client.connect()
  for (const name of databases) {
    const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [name])
    if (!rowCount) await client.query(`create database "${name}"`)
  }
  await client.end()

  return { stop: () => server.stop().catch(() => {}) }
}
