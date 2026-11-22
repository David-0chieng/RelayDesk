import type { HttpMethod } from "@/lib/docs/api/types"
import { cn } from "@/lib/utils"

const STYLE: Record<HttpMethod, string> = {
  GET: "bg-emerald-500/12 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300 dark:ring-emerald-400/25",
  POST: "bg-blue-500/12 text-blue-700 ring-blue-600/20 dark:text-blue-300 dark:ring-blue-400/25",
  PATCH: "bg-amber-500/14 text-amber-800 ring-amber-600/25 dark:text-amber-300 dark:ring-amber-400/25",
  DELETE: "bg-red-500/12 text-red-700 ring-red-600/20 dark:text-red-300 dark:ring-red-400/25",
}

const LABEL: Record<HttpMethod, string> = { GET: "GET", POST: "POST", PATCH: "PATCH", DELETE: "DEL" }

/** GET green, POST blue, PATCH orange, DELETE red, as in most API references. */
export function MethodBadge({ method, size = "sm", className }: { method: HttpMethod; size?: "xs" | "sm" | "md"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded font-mono font-semibold tracking-tight ring-1 ring-inset",
        size === "xs" && "h-[18px] min-w-[38px] px-1 text-[10px]",
        size === "sm" && "h-5 min-w-[44px] px-1.5 text-[11px]",
        size === "md" && "h-7 min-w-[52px] rounded-md px-2 text-[12.5px]",
        STYLE[method],
        className
      )}
    >
      {size === "md" ? method : LABEL[method]}
    </span>
  )
}
