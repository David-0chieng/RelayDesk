"use client"

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react"
import { IconAlertCircle, IconCheck, IconX } from "@tabler/icons-react"

import { cn } from "@/lib/utils"

interface Toast {
  id: number
  message: string
  tone: "default" | "error"
  action?: { label: string; onClick: () => void }
}

type ShowToast = (message: string, options?: { tone?: Toast["tone"]; action?: Toast["action"]; duration?: number }) => void

const ToastContext = createContext<ShowToast>(() => {})

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), [])

  const show = useCallback<ShowToast>(
    (message, options = {}) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-2), { id, message, tone: options.tone ?? "default", action: options.action }])
      setTimeout(() => dismiss(id), options.duration ?? (options.action ? 6000 : 3500))
    },
    [dismiss]
  )

  const value = useMemo(() => show, [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex max-w-md min-w-0 animate-in items-center gap-3 rounded-xl px-4 py-2.5 text-[13px] shadow-lg fade-in slide-in-from-bottom-2",
              toast.tone === "error" ? "bg-[#b42318] text-white" : "bg-[#151a2d] text-white dark:bg-[#2a3047]"
            )}
          >
            {toast.tone === "error" ? <IconAlertCircle className="size-4 shrink-0" /> : <IconCheck className="size-4 shrink-0 text-emerald-400" />}
            <span className="min-w-0 flex-1">{toast.message}</span>
            {toast.action ? (
              <button
                type="button"
                onClick={() => {
                  toast.action!.onClick()
                  dismiss(toast.id)
                }}
                className="shrink-0 rounded-md px-2 py-0.5 font-semibold text-brand-300 hover:bg-white/10"
              >
                {toast.action.label}
              </button>
            ) : null}
            <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss" className="-mr-1 shrink-0 rounded-md p-0.5 text-white/60 hover:text-white">
              <IconX className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
