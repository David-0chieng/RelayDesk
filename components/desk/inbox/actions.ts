"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

import type { ConversationDTO, ConversationListItemDTO } from "@/lib/shared/dto"
import type { ConversationStatus, Priority } from "@/lib/shared/types"
import { api, errorMessage } from "@/lib/client/api"
import { applyConversation, keys, useBootstrap } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"

export interface ConversationPatch {
  status?: ConversationStatus
  snoozedUntil?: string | null
  priority?: Priority
  assigneeId?: string | null
  teamId?: string | null
  muted?: boolean
  slaPolicyId?: string | null
}

type Target = Pick<ConversationListItemDTO, "id"> & Partial<ConversationListItemDTO>

/** Snooze presets, as in most help desks. Tomorrow and next week start at 9:00 local time. */
export function snoozeOptions(now = new Date()) {
  const at = (days: number, hour: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() + days)
    date.setHours(hour, 0, 0, 0)
    return date
  }
  const daysToMonday = ((8 - now.getDay()) % 7) || 7
  return [
    { label: "Until the customer replies", until: null },
    { label: "An hour from now", until: new Date(now.getTime() + 3_600_000) },
    { label: "Tomorrow at 9:00", until: at(1, 9) },
    { label: "Next week (Monday 9:00)", until: at(daysToMonday, 9) },
  ]
}

export function useConversationActions() {
  const client = useQueryClient()
  const toast = useToast()
  const { me } = useBootstrap()

  return useMemo(() => {
    async function update(conversation: Target, patch: ConversationPatch, options: { message?: string; undo?: ConversationPatch } = {}) {
      const before = client.getQueryData<ConversationDTO>(keys.conversation(conversation.id))
      const current = (before ?? conversation) as ConversationListItemDTO
      if (current.contact) {
        // Show the change straight away; the server's answer (or a live event) confirms it.
        applyConversation(client, { ...current, ...patch, snoozedUntil: patch.snoozedUntil ?? (patch.status ? null : current.snoozedUntil) } as ConversationListItemDTO, me.id)
      }
      try {
        const updated = await api.patch<ConversationDTO>(`/api/app/conversations/${conversation.id}`, patch)
        client.setQueryData(keys.conversation(updated.id), updated)
        applyConversation(client, updated, me.id)
        if (options.message) {
          const undo = options.undo
          toast(options.message, undo ? { action: { label: "Undo", onClick: () => void update(updated, undo) } } : undefined)
        }
        return updated
      } catch (error) {
        if (before) {
          client.setQueryData(keys.conversation(before.id), before)
          applyConversation(client, before, me.id)
        } else {
          void client.invalidateQueries({ queryKey: ["conversations"] })
        }
        toast(errorMessage(error), { tone: "error" })
        return null
      }
    }

    async function setLabels(conversation: Target, labelIds: string[]) {
      const before = client.getQueryData<ConversationDTO>(keys.conversation(conversation.id))
      if (before) client.setQueryData(keys.conversation(before.id), { ...before, labelIds })
      try {
        const updated = await api.put<ConversationDTO>(`/api/app/conversations/${conversation.id}/labels`, { labelIds })
        client.setQueryData(keys.conversation(updated.id), updated)
        applyConversation(client, updated, me.id)
      } catch (error) {
        if (before) client.setQueryData(keys.conversation(before.id), before)
        toast(errorMessage(error), { tone: "error" })
      }
    }

    async function markUnread(conversation: Target) {
      try {
        await api.delete(`/api/app/conversations/${conversation.id}/read`)
        toast("Marked as unread")
      } catch (error) {
        toast(errorMessage(error), { tone: "error" })
      }
    }

    async function bulk(ids: string[], body: { patch?: ConversationPatch; addLabelIds?: string[]; removeLabelIds?: string[] }, message: string) {
      try {
        const result = await api.post<{ updated: number; failed: { id: string; error: string }[] }>("/api/app/conversations/bulk", { ids, ...body })
        void client.invalidateQueries({ queryKey: ["conversations"] })
        void client.invalidateQueries({ queryKey: ["status-counts"] })
        if (result.failed.length) toast(`${result.updated} updated, ${result.failed.length} couldn't be: ${result.failed[0].error}`, { tone: "error" })
        else toast(message.replace("{n}", String(result.updated)))
      } catch (error) {
        toast(errorMessage(error), { tone: "error" })
      }
    }

    return { update, setLabels, markUnread, bulk }
  }, [client, me.id, toast])
}
