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
  label: SampleLanguage
  lang: "bash" | "js" | "python" | "php" | "go" | "java" | "ruby"
  code: string
}

export const SAMPLE_LANGUAGES = ["cURL", "Python", "JavaScript", "PHP", "Go", "Java", "Ruby"] as const
export type SampleLanguage = (typeof SAMPLE_LANGUAGES)[number]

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

// Double-quoted Ruby strings interpolate #{…}, #$global and #@ivar, so every # before those is escaped.
const rubyString = (value: string) => JSON.stringify(value).replace(/#(?=[{$@])/g, "\\#")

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

/** Go's map and slice literals, laid out the way gofmt would: values line up across single-line entries. */
function goLiteral(value: unknown, depth: number): string {
  if (value === null || value === undefined) return "nil"
  if (typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) {
    const type = value.length && value.every((item) => typeof item === "string") ? "[]string" : "[]any"
    if (inlineArray(value)) return `${type}{${value.map((item) => goLiteral(item, depth)).join(", ")}}`
    return `${type}{\n${value.map((item) => `${pad(depth + 1, "\t")}${goLiteral(item, depth + 1)},`).join("\n")}\n${pad(depth, "\t")}}`
  }
  const entries = Object.entries(value as Record<string, unknown>).map(([key, item]) => ({ key: `${JSON.stringify(key)}:`, value: goLiteral(item, depth + 1) }))
  if (!entries.length) return "map[string]any{}"
  // gofmt aligns runs of single-line entries; an entry spanning several lines ends the run.
  const lines: string[] = []
  for (let start = 0; start < entries.length; ) {
    let end = start
    while (end < entries.length && !entries[end].value.includes("\n")) end++
    if (end === start) end = start + 1
    const width = Math.max(...entries.slice(start, end).map((entry) => entry.key.length))
    for (const entry of entries.slice(start, end)) {
      const gap = entry.value.includes("\n") ? 1 : width - entry.key.length + 1
      lines.push(`${pad(depth + 1, "\t")}${entry.key}${" ".repeat(gap)}${entry.value},`)
    }
    start = end
  }
  return `map[string]any{\n${lines.join("\n")}\n${pad(depth, "\t")}}`
}

/* ───────── Programs ───────── */

/** A shell word: as it is when that's safe, otherwise in single quotes (a ' inside becomes '\''). */
const shellWord = (value: string) => (/^[A-Za-z0-9_.:/%=@+-]+$/.test(value) ? value : `'${value.replace(/'/g, "'\\''")}'`)

function curl(baseUrl: string, request: SampleRequest) {
  const parts = [`curl${request.method === "GET" ? "" : ` -X ${request.method}`} ${shellWord(sampleUrl(baseUrl, request))}`, `-H "Authorization: Bearer $RELAYDESK_API_KEY"`]
  if (request.body) parts.push(`-H "Content-Type: application/json"`)
  for (const [name, value] of Object.entries(request.headers ?? {})) parts.push(`-H ${shellWord(`${name}: ${value}`)}`)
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
  for (const [name, value] of Object.entries(request.headers ?? {})) headers.push(`${phpString(`${name}: ${value}`)},`)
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

function go(baseUrl: string, request: SampleRequest) {
  const method = { GET: "MethodGet", POST: "MethodPost", PATCH: "MethodPatch", DELETE: "MethodDelete" }[request.method]
  const imports = [...(request.body ? ["bytes", "encoding/json"] : []), "fmt", "io", "log", "net/http", "os"]
  const lines = [`package main`, ``, `import (`, ...imports.map((name) => `\t"${name}"`), `)`, ``, `func main() {`]
  if (request.body) lines.push(`\tpayload, err := json.Marshal(${goLiteral(request.body, 1)})`, `\tif err != nil {`, `\t\tlog.Fatal(err)`, `\t}`, ``)
  lines.push(
    `\treq, err := http.NewRequest(http.${method}, ${JSON.stringify(sampleUrl(baseUrl, request))}, ${request.body ? "bytes.NewReader(payload)" : "nil"})`,
    `\tif err != nil {`,
    `\t\tlog.Fatal(err)`,
    `\t}`,
    `\treq.Header.Set("Authorization", "Bearer "+os.Getenv("RELAYDESK_API_KEY"))`
  )
  if (request.body) lines.push(`\treq.Header.Set("Content-Type", "application/json")`)
  for (const [name, value] of Object.entries(request.headers ?? {})) lines.push(`\treq.Header.Set(${JSON.stringify(name)}, ${JSON.stringify(value)})`)
  lines.push(
    ``,
    `\tres, err := http.DefaultClient.Do(req)`,
    `\tif err != nil {`,
    `\t\tlog.Fatal(err)`,
    `\t}`,
    `\tdefer res.Body.Close()`,
    ``,
    `\tbody, err := io.ReadAll(res.Body)`,
    `\tif err != nil {`,
    `\t\tlog.Fatal(err)`,
    `\t}`,
    `\tif res.StatusCode >= 400 {`,
    `\t\tlog.Fatalf("%s: %s", res.Status, body)`,
    `\t}`,
    `\tfmt.Println(string(body))`,
    `}`
  )
  return lines.join("\n")
}

function java(baseUrl: string, request: SampleRequest) {
  const indent = " ".repeat(12)
  const lines = [
    `import java.net.URI;`,
    `import java.net.http.HttpClient;`,
    `import java.net.http.HttpRequest;`,
    `import java.net.http.HttpResponse;`,
    ``,
    `public class Main {`,
    `    public static void main(String[] args) throws Exception {`,
  ]
  if (request.body) {
    // A text block keeps the JSON readable; backslashes are doubled so JSON escapes survive Java's.
    const json = JSON.stringify(request.body, null, 2).replace(/\\/g, "\\\\")
    lines.push(`        String body = """`, ...json.split("\n").map((line) => `${indent}${line}`), `${indent}""";`, ``)
  }
  const publisher = request.body ? "HttpRequest.BodyPublishers.ofString(body)" : ""
  const verb = { GET: ".GET()", POST: `.POST(${publisher})`, PATCH: `.method("PATCH", ${publisher})`, DELETE: ".DELETE()" }[request.method]
  lines.push(
    `        HttpRequest request = HttpRequest.newBuilder()`,
    `            .uri(URI.create(${JSON.stringify(sampleUrl(baseUrl, request))}))`,
    `            .header("Authorization", "Bearer " + System.getenv("RELAYDESK_API_KEY"))`
  )
  if (request.body) lines.push(`            .header("Content-Type", "application/json")`)
  for (const [name, value] of Object.entries(request.headers ?? {})) lines.push(`            .header(${JSON.stringify(name)}, ${JSON.stringify(value)})`)
  lines.push(
    `            ${verb}`,
    `            .build();`,
    ``,
    ...(baseUrl.startsWith("http://")
      ? [
          `        // Over plain http, Java asks to upgrade to HTTP/2 first, which many servers refuse; use HTTP/1.1.`,
          `        HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();`,
          `        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());`,
        ]
      : [`        HttpResponse<String> response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());`]),
    `        if (response.statusCode() >= 400) {`,
    `            throw new RuntimeException(response.statusCode() + ": " + response.body());`,
    `        }`,
    `        System.out.println(response.body());`,
    `    }`,
    `}`
  )
  return lines.join("\n")
}

const GENERATORS: Record<SampleLanguage, { lang: Sample["lang"]; generate: (baseUrl: string, request: SampleRequest) => string }> = {
  cURL: { lang: "bash", generate: curl },
  Python: { lang: "python", generate: python },
  JavaScript: { lang: "js", generate: node },
  PHP: { lang: "php", generate: php },
  Go: { lang: "go", generate: go },
  Java: { lang: "java", generate: java },
  Ruby: { lang: "ruby", generate: ruby },
}

/** The same request in every language, in the order the docs show them. */
export function requestSamples(baseUrl: string, request: SampleRequest): Sample[] {
  return SAMPLE_LANGUAGES.map((label) => ({ label, lang: GENERATORS[label].lang, code: GENERATORS[label].generate(baseUrl, request) }))
}

export const requestSample = (language: SampleLanguage, baseUrl: string, request: SampleRequest): Sample => ({
  label: language,
  lang: GENERATORS[language].lang,
  code: GENERATORS[language].generate(baseUrl, request),
})
