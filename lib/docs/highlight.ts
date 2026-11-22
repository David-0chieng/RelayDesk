import "server-only"

import { createHighlighterCore, type HighlighterCore, type ShikiTransformer } from "shiki/core"
import { createJavaScriptRegexEngine } from "shiki/engine/javascript"

export type CodeLang =
  | "bash"
  | "json"
  | "js"
  | "ts"
  | "tsx"
  | "jsx"
  | "python"
  | "php"
  | "ruby"
  | "go"
  | "java"
  | "html"
  | "vue"
  | "liquid"
  | "http"
  | "yaml"
  | "diff"
  | "text"

const GRAMMAR: Record<Exclude<CodeLang, "text">, string> = {
  bash: "bash",
  json: "json",
  js: "javascript",
  ts: "typescript",
  tsx: "tsx",
  jsx: "jsx",
  python: "python",
  php: "php",
  ruby: "ruby",
  go: "go",
  java: "java",
  html: "html",
  vue: "vue",
  liquid: "liquid",
  http: "http",
  yaml: "yaml",
  diff: "diff",
}

/** What people write after the fence → the grammar we load. Anything else is plain text. */
const ALIASES: Record<string, CodeLang> = {
  sh: "bash",
  shell: "bash",
  console: "bash",
  zsh: "bash",
  env: "bash",
  javascript: "js",
  node: "js",
  mjs: "js",
  typescript: "ts",
  py: "python",
  rb: "ruby",
  golang: "go",
  yml: "yaml",
  jsonc: "json",
  xml: "html",
}

export function codeLang(name: string): CodeLang {
  const key = name.toLowerCase()
  if (key in GRAMMAR) return key as CodeLang
  return ALIASES[key] ?? "text"
}

let highlighter: Promise<HighlighterCore> | null = null

// Only the grammars the docs use, with the JavaScript regex engine so there's no WASM to load.
function load() {
  highlighter ??= createHighlighterCore({
    themes: [import("shiki/themes/github-light.mjs"), import("shiki/themes/github-dark-default.mjs")],
    langs: [
      import("shiki/langs/bash.mjs"),
      import("shiki/langs/json.mjs"),
      import("shiki/langs/javascript.mjs"),
      import("shiki/langs/typescript.mjs"),
      import("shiki/langs/tsx.mjs"),
      import("shiki/langs/jsx.mjs"),
      import("shiki/langs/python.mjs"),
      import("shiki/langs/php.mjs"),
      import("shiki/langs/ruby.mjs"),
      import("shiki/langs/go.mjs"),
      import("shiki/langs/java.mjs"),
      import("shiki/langs/html.mjs"),
      import("shiki/langs/vue.mjs"),
      import("shiki/langs/liquid.mjs"),
      import("shiki/langs/http.mjs"),
      import("shiki/langs/yaml.mjs"),
      import("shiki/langs/diff.mjs"),
    ],
    engine: createJavaScriptRegexEngine(),
  })
  return highlighter
}

/** Marks lines (1-based) so CSS can tint them. */
const highlightLines = (lines: Set<number>): ShikiTransformer => ({
  name: "docs-highlight-lines",
  line(node, line) {
    if (lines.has(line)) this.addClassToHast(node, "highlighted")
  },
})

/** Highlighted HTML with light colours inline and dark ones in --shiki-dark (see the docs CSS). */
export async function highlight(code: string, lang: CodeLang | string, options: { highlight?: Set<number> } = {}): Promise<string> {
  const shiki = await load()
  const resolved = codeLang(lang)
  return shiki.codeToHtml(code, {
    lang: resolved === "text" ? "text" : GRAMMAR[resolved],
    themes: { light: "github-light", dark: "github-dark-default" },
    defaultColor: "light",
    transformers: options.highlight?.size ? [highlightLines(options.highlight)] : [],
  })
}
