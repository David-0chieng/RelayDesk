"use client"

import { Fragment, useEffect, useState, useSyncExternalStore } from "react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"

const OPEN_EVENT = "relaydesk:shortcuts"

/** Opens the shortcuts sheet from anywhere, e.g. the account menu. */
export const openShortcuts = () => window.dispatchEvent(new Event(OPEN_EVENT))

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")

const noSubscription = () => () => {}

/** What the desk's keyboard shortcuts are. Press ? anywhere outside a text box to see them. */
export function ShortcutsDialog() {
  const [open, setOpen] = useState(false)
  const mac = useSyncExternalStore(noSubscription, () => /Mac|iPhone|iPad|iPod/.test(navigator.platform), () => false)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "?" || event.metaKey || event.ctrlKey || event.altKey || typingIn(event.target)) return
      event.preventDefault()
      setOpen((value) => !value)
    }
    const show = () => setOpen(true)
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener(OPEN_EVENT, show)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener(OPEN_EVENT, show)
    }
  }, [])

  const alt = mac ? "⌥" : "Alt"
  const mod = mac ? "⌘" : "Ctrl"
  const groups: Array<{ title: string; items: Array<{ keys: string[][]; label: string }> }> = [
    {
      title: "Anywhere",
      items: [
        { keys: [[mod, "K"]], label: "Search conversations and customers" },
        { keys: [["?"]], label: "Show these shortcuts" },
      ],
    },
    {
      title: "Conversations",
      items: [
        { keys: [[alt, "J"]], label: "Next conversation in the list" },
        { keys: [[alt, "K"]], label: "Previous conversation" },
        { keys: [[alt, "L"]], label: "Write a reply" },
        { keys: [[alt, "P"]], label: "Write a private note" },
        { keys: [[alt, "E"]], label: "Resolve" },
      ],
    },
    {
      title: "Writing",
      items: [
        { keys: [["Enter"]], label: "Send a chat reply" },
        { keys: [["Shift", "Enter"]], label: "New line in a chat reply" },
        { keys: [[mod, "Enter"]], label: "Send, email replies included" },
        { keys: [["/"]], label: "Insert a saved reply" },
        { keys: [["@"]], label: "Mention a teammate in a note" },
        { keys: [["↑"], ["↓"]], label: "Move through suggestions" },
        { keys: [["Esc"]], label: "Close suggestions" },
      ],
    },
  ]

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="border-b border-desk-line px-5 pt-4 pb-3">
          <DialogTitle className="text-base">Keyboard shortcuts</DialogTitle>
          <DialogDescription>{mac ? "⌥ is the Option key. Press ? any time to see this list." : "Press ? any time to see this list."}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[70dvh] space-y-5 overflow-y-auto px-5 py-4">
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.06em] text-desk-ink-3 uppercase">{group.title}</h3>
              <dl className="divide-y divide-desk-line">
                {group.items.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-4 py-2 text-[13px]">
                    <dt className="text-desk-ink-2">{item.label}</dt>
                    <dd className="flex shrink-0 items-center gap-1.5">
                      {item.keys.map((combo, index) => (
                        <Fragment key={combo.join("+")}>
                          {index > 0 ? <span className="text-[11px] text-desk-ink-3">or</span> : null}
                          <span className="flex items-center gap-1">
                            {combo.map((key) => (
                              <Kbd key={key} className="h-6 min-w-6 rounded-md border border-desk-line bg-desk-subtle px-1.5 text-[11.5px] text-desk-ink shadow-[0_1px_0_var(--color-desk-line)]">
                                {key}
                              </Kbd>
                            ))}
                          </span>
                        </Fragment>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
