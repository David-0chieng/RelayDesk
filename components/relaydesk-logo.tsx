"use client"

import { useId } from "react"

import { cn } from "@/lib/utils"

/** Headset + speech bubble mark. Each instance gets its own gradient id so it
 *  still paints when another copy on the page is hidden (e.g. a closed sheet). */
export function RelayDeskMark({
  className,
  ...props
}: React.ComponentProps<"svg">) {
  const gradientId = `relaydesk-gradient-${useId()}`
  const paint = `url(#${gradientId})`

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={cn("size-10 shrink-0", className)}
      {...props}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="24"
          y1="6"
          x2="24"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFD77A" />
          <stop offset="1" stopColor="#EFA23A" />
        </linearGradient>
      </defs>
      <g stroke={paint} strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.5 25.5a14.5 14.5 0 0 1 29 0" strokeWidth="3.6" />
        <path
          d="M20.13 35.55A8.5 8.5 0 1 0 16.45 31.87L14.56 37.44Z"
          strokeWidth="3"
        />
        <path d="M38.5 35.5v.5a5.5 5.5 0 0 1-5.5 5.5H29.5" strokeWidth="3" />
      </g>
      <g fill={paint}>
        <rect x="5.5" y="22.5" width="8" height="13" rx="4" />
        <rect x="34.5" y="22.5" width="8" height="13" rx="4" />
        <circle cx="20.2" cy="28" r="1.75" />
        <circle cx="24" cy="28" r="1.75" />
        <circle cx="27.8" cy="28" r="1.75" />
      </g>
    </svg>
  )
}
