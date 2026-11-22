import type { HighlighterCore } from "shiki/core"

/**
 * Shiki in the browser for Try it, where the code changes as you type. Loaded on first use, with
 * only the request languages and JSON, and the same themes as the server so blocks look alike.
 */

const GRAMMARS = { bash: "bash", json: "json", js: "javascript", python: "python", php: "php", go: "go", java: "java", ruby: "ruby" } as const
export type BrowserLang = keyof typeof GRAMMARS

let loading: Promise<HighlighterCore> | null = null

function load() {
  loading ??= Promise.all([import("shiki/core"), import("shiki/engine/javascript")]).then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
    createHighlighterCore({
      themes: [import("shiki/themes/github-light.mjs"), import("shiki/themes/github-dark-default.mjs")],
      langs: [
        import("shiki/langs/bash.mjs"),
        import("shiki/langs/json.mjs"),
        import("shiki/langs/javascript.mjs"),
        import("shiki/langs/python.mjs"),
        import("shiki/langs/php.mjs"),
        import("shiki/langs/go.mjs"),
        import("shiki/langs/java.mjs"),
        import("shiki/langs/ruby.mjs"),
      ],
      engine: createJavaScriptRegexEngine(),
    })
  )
  return loading
}

export async function highlightInBrowser(code: string, lang: BrowserLang) {
  const shiki = await load()
  return shiki.codeToHtml(code, { lang: GRAMMARS[lang], themes: { light: "github-light", dark: "github-dark-default" }, defaultColor: "light" })
}
