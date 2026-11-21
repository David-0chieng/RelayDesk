import "server-only"

import { createHighlighterCore, type HighlighterCore } from "shiki/core"
import { createJavaScriptRegexEngine } from "shiki/engine/javascript"

export type CodeLang = "bash" | "json" | "js" | "ts" | "tsx" | "jsx" | "python" | "php" | "ruby" | "go" | "html" | "vue" | "liquid" | "http" | "text"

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
  html: "html",
  vue: "vue",
  liquid: "liquid",
  http: "http",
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
      import("shiki/langs/html.mjs"),
      import("shiki/langs/vue.mjs"),
      import("shiki/langs/liquid.mjs"),
      import("shiki/langs/http.mjs"),
    ],
    engine: createJavaScriptRegexEngine(),
  })
  return highlighter
}

/** Highlighted HTML with light colours inline and dark ones in --shiki-dark (see globals.css). */
export async function highlight(code: string, lang: CodeLang): Promise<string> {
  const shiki = await load()
  return shiki.codeToHtml(code, {
    lang: lang === "text" ? "text" : GRAMMAR[lang],
    themes: { light: "github-light", dark: "github-dark-default" },
    defaultColor: "light",
  })
}
