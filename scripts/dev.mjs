// `npm run dev`: everything local development needs, in one command.
//  1. Creates .env.local with fresh secrets the first time (and adds any that are missing).
//  2. Starts the local Postgres if DATABASE_URL points at it and it isn't running yet.
//  3. Applies database migrations.
//  4. Runs `next dev`. Ctrl+C stops the web server and the database it started.
import { spawn, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import net from "node:net"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
process.chdir(root)
const localPort = Number(process.env.LOCAL_PG_PORT ?? 54329)
const secret = (bytes) => randomBytes(bytes).toString("base64url")

const envFile = path.join(root, ".env.local")
if (!existsSync(envFile)) {
  writeFileSync(
    envFile,
    [
      "# Local development settings (not committed). See .env.example for every option.",
      `DATABASE_URL=postgres://postgres:postgres@localhost:${localPort}/relaydesk`,
      "APP_URL=http://localhost:3000",
      `APP_SECRET=${secret(32)}`,
      `CRON_SECRET=${secret(24)}`,
      "",
    ].join("\n")
  )
  console.log("Created .env.local with new secrets.")
} else {
  const current = readFileSync(envFile, "utf8")
  const missing = [
    ["APP_SECRET", 32],
    ["CRON_SECRET", 24],
  ].filter(([name]) => !new RegExp(`^${name}=.+`, "m").test(current))
  if (missing.length) {
    appendFileSync(envFile, `${current.endsWith("\n") ? "" : "\n"}${missing.map(([name, bytes]) => `${name}=${secret(bytes)}`).join("\n")}\n`)
    console.log(`Added ${missing.map(([name]) => name).join(" and ")} to .env.local.`)
  }
}
process.loadEnvFile(envFile)

const portOpen = (port, host) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host })
    socket.once("connect", () => {
      socket.end()
      resolve(true)
    })
    socket.once("error", () => resolve(false))
    socket.setTimeout(1500, () => {
      socket.destroy()
      resolve(false)
    })
  })

let database = null
const databaseUrl = new URL(process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? `postgres://localhost:${localPort}`)
const isLocalDatabase = ["localhost", "127.0.0.1", "[::1]"].includes(databaseUrl.hostname) && Number(databaseUrl.port || 5432) === localPort
if (isLocalDatabase && !(await portOpen(localPort, "127.0.0.1"))) {
  if (!existsSync(path.join(root, "scripts", "local-db", "node_modules", "embedded-postgres"))) {
    console.log("Installing the local Postgres (first run only) …")
    const npm = process.platform === "win32" ? "npm.cmd" : "npm"
    const install = spawnSync(npm, ["install", "--prefix", "scripts/local-db", "--no-audit", "--no-fund", "--loglevel=error"], { stdio: "inherit", shell: process.platform === "win32" })
    if (install.status !== 0) process.exit(install.status ?? 1)
  }
  const { startLocalPostgres } = await import(pathToFileURL(path.join(root, "scripts", "local-db", "server.mjs")).href)
  database = await startLocalPostgres({ port: localPort })
  console.log(`Local Postgres is running on port ${localPort}.`)
}

async function shutdown(code) {
  if (database) await database.stop()
  process.exit(code)
}

const migrate = spawnSync(process.execPath, [path.join(root, "scripts", "migrate.mjs")], { stdio: "inherit" })
if (migrate.status !== 0) await shutdown(migrate.status ?? 1)

const next = spawn(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "dev", ...process.argv.slice(2)], { stdio: "inherit" })
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (!next.killed) next.kill(signal)
  })
}
next.on("exit", (code, signal) => void shutdown(code ?? (signal ? 0 : 1)))
