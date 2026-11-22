"use client"

import type { ReactNode } from "react"

import { useTabChoice } from "@/components/docs/code-client"
import { cn } from "@/lib/utils"

/** Prose in tabs (e.g. per platform). The choice is shared with every block that has the same tabs. */
export function ContentTabs({ labels, syncKey, children }: { labels: string[]; syncKey: string; children: ReactNode[] }) {
  const tabs = labels.map((label) => ({ label }))
  const { tab, choose } = useTabChoice(tabs, syncKey)
  const active = tabs.indexOf(tab)
  return (
    <div className="docs-tabs">
      <div role="tablist" className="docs-tabs-list no-scrollbar">
        {labels.map((label, index) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={index === active}
            onClick={() => choose(label)}
            className={cn("docs-tabs-tab", index === active && "docs-tabs-tab-active")}
          >
            {label}
          </button>
        ))}
      </div>
      {children.map((panel, index) => (
        <div key={labels[index]} role="tabpanel" aria-label={labels[index]} hidden={index !== active}>
          {panel}
        </div>
      ))}
    </div>
  )
}
