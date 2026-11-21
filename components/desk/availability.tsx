"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"

import type { BootstrapDTO } from "@/lib/shared/dto"
import type { Availability } from "@/lib/shared/types"
import { api, errorMessage } from "@/lib/client/api"
import { keys } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"

export const AVAILABILITY_OPTIONS: Array<{ value: Availability; label: string; hint: string }> = [
  { value: "online", label: "Online", hint: "New conversations can be assigned to you" },
  { value: "busy", label: "Busy", hint: "Keep your conversations, but no new ones" },
  { value: "offline", label: "Offline", hint: "Nothing new is assigned to you" },
]

export function useSetAvailability() {
  const client = useQueryClient()
  const toast = useToast()
  return useCallback(
    async (availability: Availability) => {
      const before = client.getQueryData<BootstrapDTO>(keys.bootstrap)
      if (!before) return
      client.setQueryData<BootstrapDTO>(keys.bootstrap, { ...before, me: { ...before.me, availability } })
      try {
        await api.patch("/api/app/me", { availability })
      } catch (error) {
        client.setQueryData(keys.bootstrap, before)
        toast(errorMessage(error), { tone: "error" })
      }
    },
    [client, toast]
  )
}
