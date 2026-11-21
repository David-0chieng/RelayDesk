"use client"

// Runs during HTML parsing so a saved dark theme is applied before first paint.
const themeScript = `(function(){try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}})()`

/**
 * Real JavaScript in the server HTML. If React ever renders it in the browser (Next does that for
 * 404 pages in development) it becomes an inert data block, since scripts React creates never run.
 */
export function ThemeScript() {
  return <script suppressHydrationWarning type={typeof window === "undefined" ? "text/javascript" : "text/plain"} dangerouslySetInnerHTML={{ __html: themeScript }} />
}
