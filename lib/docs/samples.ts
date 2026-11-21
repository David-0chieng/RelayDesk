/**
 * Turns one API request into the same call in several languages, so the examples can't drift
 * apart. The test suite runs these against a real server.
 */
export interface SampleRequest {
  method: "GET" | "POST" | "PATCH" | "DELETE"
  /** Path after the base URL, e.g. "/conversations/42". */
  path: string
  query?: Record<string, string | number>
  body?: Record<string, unknown>
  headers?: Record<string, string>
}

export interface Sample {
  label: string
  lang: "bash" | "js" | "python" | "php" | "ruby"
  code: string
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const pad = (depth: number, unit = "  ") => unit.repeat(depth)

export function sampleUrl(baseUrl: string, request: SampleRequest) {
  const query = request.query ? new URLSearchParams(Object.entries(request.query).map(([name, value]) => [name, String(value)])).toString() : ""
  return `${baseUrl}${request.path}${query ? `?${query}` : ""}`
}

/* ───────── Literals in each language ───────── */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

const inlineArray = (value: unknown[]) => value.every((item) => item === null || typeof item !== "object")

function jsLiteral(value: unknown, depth: number): string {
  if (Array.isArray(value)) {
    if (inlineArray(value)) return `[${value.map((item) => jsLiteral(item, depth)).join(", ")}]`
    return `[\n${value.map((item) => `${pad(depth + 1)}${jsLiteral(item, depth + 1)},`).join("\n")}\n${pad(depth)}]`
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value)
    if (!entries.length) return "{}"
    const lines = entries.map(([key, item]) => `${pad(depth + 1)}${IDENTIFIER.test(key) ? key : JSON.stringify(key)}: ${jsLiteral(item, depth + 1)},`)
    return `{\n${lines.join("\n")}\n${pad(depth)}}`
  }
  return JSON.stringify(value)
}

function pythonLiteral(value: unknown, depth: number): string {
  if (value === null || value === undefined) return "None"
  if (value === true) return "True"
  if (value === false) return "False"
  if (Array.isArray(value)) {
    if (inlineArray(value)) return `[${value.map((item) => pythonLiteral(item, depth)).join(", ")}]`
    return `[\n${value.map((item) => `${pad(depth + 1, "    ")}${pythonLiteral(item, depth + 1)},`).join("\n")}\n${pad(depth, "    ")}]`
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value)
    if (!entries.length) return "{}"
    const lines = entries.map(([key, item]) => `${pad(depth + 1, "    ")}${JSON.stringify(key)}: ${pythonLiteral(item, depth + 1)},`)
    return `{\n${lines.join("\n")}\n${pad(depth, "    ")}}`
  }
  return JSON.stringify(value)
}

const phpString = (value: string) => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`

function phpLiteral(value: unknown, depth: number): string {
  if (value === null || value === undefined) return "null"
  if (typeof value === "string") return phpString(value)
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  if (Array.isArray(value)) {
    if (inlineArray(value)) return `[${value.map((item) => phpLiteral(item, depth)).join(", ")}]`
    return `[\n${value.map((item) => `${pad(depth + 1, "    ")}${phpLiteral(item, depth + 1)},`).join("\n")}\n${pad(depth, "    ")}]`
  }
  const entries = Object.entries(value as Record<string, unknown>)
  // An empty PHP array encodes as a JSON list; an empty object needs stdClass.
  if (!entries.length) return "new stdClass()"
  const lines = entries.map(([key, item]) => `${pad(depth + 1, "    ")}${phpString(key)} => ${phpLiteral(item, depth + 1)},`)
  return `[\n${lines.join("\n")}\n${pad(depth, "    ")}]`
}

const rubyString = (value: string) => JSON.stringify(value).replace(/#\{/g, "\\#{")

function rubyLiteral(value: unknown, depth: number): string {
  if (value === null || value === undefined) return "nil"
  if (typeof value === "string") return rubyString(value)
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  if (Array.isArray(value)) {
    if (inlineArray(value)) return `[${value.map((item) => rubyLiteral(item, depth)).join(", ")}]`
    return `[\n${value.map((item) => `${pad(depth + 1)}${rubyLiteral(item, depth + 1)},`).join("\n")}\n${pad(depth)}]`
  }
  const entries = Object.entries(value as Record<string, unknown>)
  if (!entries.length) return "{}"
  const lines = entries.map(([key, item]) => `${pad(depth + 1)}${/^[a-z_][A-Za-z0-9_]*$/.test(key) ? `${key}:` : `${rubyString(key)} =>`} ${rubyLiteral(item, depth + 1)},`)
  return `{\n${lines.join("\n")}\n${pad(depth)}}`
}

/* ───────── Programs ───────── */

function curl(baseUrl: string, request: SampleRequest) {
  const url = sampleUrl(baseUrl, request)
  const parts = [`curl${request.method === "GET" ? "" : ` -X ${request.method}`} ${/[?&]/.test(url) ? `"${url}"` : url}`, `-H "Authorization: Bearer $RELAYDESK_API_KEY"`]
  if (request.body) parts.push(`-H "Content-Type: application/json"`)
  for (const [name, value] of Object.entries(request.headers ?? {})) parts.push(`-H "${name}: ${value}"`)
  if (request.body) {
    const json = JSON.stringify(request.body, null, 2).replace(/'/g, "'\\''")
    parts.push(`-d '${json.replace(/\n/g, "\n  ")}'`)
  }
  return parts.join(" \\\n  ")
}

function node(baseUrl: string, request: SampleRequest) {
  const headers = [`Authorization: \`Bearer \${process.env.RELAYDESK_API_KEY}\`,`]
  if (request.body) headers.push(`"Content-Type": "application/json",`)
  for (const [name, value] of Object.entries(request.headers ?? {})) headers.push(`${JSON.stringify(name)}: ${JSON.stringify(value)},`)
  const options = [
    ...(request.method === "GET" ? [] : [`  method: "${request.method}",`]),
    `  headers: {\n${headers.map((line) => `    ${line}`).join("\n")}\n  },`,
    ...(request.body ? [`  body: JSON.stringify(${jsLiteral(request.body, 1)}),`] : []),
  ]
  return [
    `const response = await fetch(${JSON.stringify(sampleUrl(baseUrl, request))}, {`,
    ...options,
    `})`,
    ``,
    `const data = await response.json()`,
    `if (!response.ok) throw new Error(\`\${data.code}: \${data.error} (request \${data.requestId})\`)`,
    `console.log(data)`,
  ].join("\n")
}

function python(baseUrl: string, request: SampleRequest) {
  const headers = [`"Authorization": f"Bearer {os.environ['RELAYDESK_API_KEY']}"`]
  for (const [name, value] of Object.entries(request.headers ?? {})) headers.push(`${JSON.stringify(name)}: ${JSON.stringify(value)}`)
  const args = [
    `    ${JSON.stringify(`${baseUrl}${request.path}`)},`,
    ...(request.query ? [`    params=${pythonLiteral(request.query, 1)},`] : []),
    headers.length === 1 ? `    headers={${headers[0]}},` : `    headers={\n${headers.map((line) => `        ${line},`).join("\n")}\n    },`,
    ...(request.body ? [`    json=${pythonLiteral(request.body, 1)},`] : []),
    `    timeout=30,`,
  ]
  return [
    `import os`,
    ``,
    `import requests`,
    ``,
    `response = requests.${request.method.toLowerCase()}(`,
    ...args,
    `)`,
    `data = response.json()`,
    `if not response.ok:`,
    `    raise RuntimeError(f"{data['code']}: {data['error']} (request {data['requestId']})")`,
    `print(data)`,
  ].join("\n")
}

function php(baseUrl: string, request: SampleRequest) {
  const headers = [`"Authorization: Bearer " . getenv("RELAYDESK_API_KEY"),`]
  if (request.body) headers.push(`"Content-Type: application/json",`)
  for (const [name, value] of Object.entries(request.headers ?? {})) headers.push(`${JSON.stringify(`${name}: ${value}`)},`)
  const options = [
    ...(request.method === "GET" ? [] : [`    CURLOPT_CUSTOMREQUEST => "${request.method}",`]),
    `    CURLOPT_HTTPHEADER => [\n${headers.map((line) => `        ${line}`).join("\n")}\n    ],`,
    ...(request.body ? [`    CURLOPT_POSTFIELDS => json_encode(${phpLiteral(request.body, 1)}),`] : []),
    `    CURLOPT_RETURNTRANSFER => true,`,
  ]
  return [
    `<?php`,
    ``,
    `$ch = curl_init(${JSON.stringify(sampleUrl(baseUrl, request))});`,
    `curl_setopt_array($ch, [`,
    ...options,
    `]);`,
    `$data = json_decode(curl_exec($ch), true);`,
    `if (curl_getinfo($ch, CURLINFO_RESPONSE_CODE) >= 400) {`,
    `    throw new RuntimeException("{$data['code']}: {$data['error']} (request {$data['requestId']})");`,
    `}`,
    `print_r($data);`,
  ].join("\n")
}

function ruby(baseUrl: string, request: SampleRequest) {
  const klass = { GET: "Get", POST: "Post", PATCH: "Patch", DELETE: "Delete" }[request.method]
  const lines = [
    `require "json"`,
    `require "net/http"`,
    ``,
    `uri = URI(${rubyString(sampleUrl(baseUrl, request))})`,
    `request = Net::HTTP::${klass}.new(uri)`,
    `request["Authorization"] = "Bearer #{ENV.fetch("RELAYDESK_API_KEY")}"`,
  ]
  if (request.body) lines.push(`request["Content-Type"] = "application/json"`)
  for (const [name, value] of Object.entries(request.headers ?? {})) lines.push(`request[${rubyString(name)}] = ${rubyString(value)}`)
  if (request.body) lines.push(`request.body = JSON.generate(${rubyLiteral(request.body, 0)})`)
  lines.push(
    ``,
    `response = Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == "https") { |http| http.request(request) }`,
    `data = JSON.parse(response.body)`,
    `raise "#{data["code"]}: #{data["error"]} (request #{data["requestId"]})" unless response.is_a?(Net::HTTPSuccess)`,
    `puts JSON.pretty_generate(data)`
  )
  return lines.join("\n")
}

export function requestSamples(baseUrl: string, request: SampleRequest): Sample[] {
  return [
    { label: "cURL", lang: "bash", code: curl(baseUrl, request) },
    { label: "Node.js", lang: "js", code: node(baseUrl, request) },
    { label: "Python", lang: "python", code: python(baseUrl, request) },
    { label: "PHP", lang: "php", code: php(baseUrl, request) },
    { label: "Ruby", lang: "ruby", code: ruby(baseUrl, request) },
  ]
}
