import "server-only"

import { INSTAGRAM_GRAPH_URL } from "../env"
import { DeliveryError, inboxSecrets, type InboxRow, type OutgoingContext } from "./dispatch"
import { graph } from "./meta"
import { handleMessagingWebhook, sendMessaging, type MessagingWebhook } from "./messenger"

/**
 * Instagram direct messages through the Instagram API with Instagram Login
 * (graph.instagram.com). The account must be a professional (business or creator) account.
 */
export interface InstagramConfig {
  igUserId: string
  username: string
  humanAgentTag?: boolean
}
export interface InstagramSecrets {
  accessToken: string
  appSecret: string
  verifyToken: string
}

export async function sendInstagram(context: OutgoingContext) {
  const secrets = inboxSecrets<InstagramSecrets>(context.inbox)
  const config = context.inbox.config as unknown as InstagramConfig
  if (!secrets.accessToken || !config.igUserId) throw new DeliveryError("This Instagram inbox isn't connected yet. Add the account ID and access token in Settings → Inboxes.")
  if (!context.sourceId) throw new DeliveryError("This customer has no Instagram id on file.")
  return sendMessaging(context, (message, tagged) =>
    graph<{ message_id?: string }>(`${config.igUserId}/messages`, {
      base: INSTAGRAM_GRAPH_URL,
      token: secrets.accessToken!,
      body: {
        recipient: { id: context.sourceId },
        ...(tagged ? { messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" } : {}),
        message,
      },
    })
  )
}

export async function instagramProfile(inbox: InboxRow, igsid: string) {
  const secrets = inboxSecrets<InstagramSecrets>(inbox)
  if (!secrets.accessToken) return {}
  const profile = await graph<{ name?: string; username?: string; profile_pic?: string }>(igsid, {
    base: INSTAGRAM_GRAPH_URL,
    token: secrets.accessToken,
    query: { fields: "name,username,profile_pic" },
  })
  return {
    name: profile.name || (profile.username ? `@${profile.username}` : null),
    avatarUrl: profile.profile_pic ?? null,
  }
}

export async function handleInstagramWebhook(inbox: InboxRow, payload: MessagingWebhook) {
  const config = inbox.config as unknown as InstagramConfig
  await handleMessagingWebhook(inbox, payload, {
    ownId: config.igUserId,
    lookupProfile: (igsid) => instagramProfile(inbox, igsid),
  })
}

export async function verifyInstagram(accessToken: string) {
  return graph<{ user_id?: string; id?: string; username?: string; name?: string }>("me", {
    base: INSTAGRAM_GRAPH_URL,
    token: accessToken,
    query: { fields: "user_id,username,name" },
  })
}
