import "server-only"

import type { Channel } from "@/lib/shared/types"

import { defer } from "./defer"

export interface AutomationTrigger {
  workspaceId: string
  event: "conversation_created" | "message_created" | "conversation_updated" | "conversation_resolved"
  conversationId: string
  messageId?: string
  /** Changes made by an automation don't trigger more automations (loop guard). */
  fromAutomation?: boolean
}

export interface WebhookTrigger {
  workspaceId: string
  event: string
  payload: Record<string, unknown>
}

/** Work that must wait until the database transaction has committed. */
export class Effects {
  deliver: { messageId: string; channel: Channel }[] = []
  automations: AutomationTrigger[] = []
  webhooks: WebhookTrigger[] = []
  csat: string[] = []

  run() {
    if (!this.deliver.length && !this.automations.length && !this.webhooks.length && !this.csat.length) return
    const { deliver, automations, webhooks, csat } = this
    defer(async () => {
      if (deliver.length) {
        const { deliverMessage } = await import("../channels/dispatch")
        for (const item of deliver) await deliverMessage(item.messageId)
      }
      if (webhooks.length) {
        const { queueWebhooks } = await import("./webhooks")
        for (const hook of webhooks) await queueWebhooks(hook.workspaceId, hook.event, hook.payload)
      }
      if (automations.length) {
        const { runAutomations } = await import("./automation")
        for (const trigger of automations) await runAutomations(trigger)
      }
    })
    if (csat.length) {
      defer(async () => {
        // Wait out the "Undo" window, so a conversation resolved by mistake doesn't survey the customer.
        await new Promise((resolve) => setTimeout(resolve, CSAT_DELAY_MS))
        const { sendCsatSurvey } = await import("./csat")
        for (const conversationId of csat) await sendCsatSurvey(conversationId)
      })
    }
  }
}

const CSAT_DELAY_MS = 20_000
