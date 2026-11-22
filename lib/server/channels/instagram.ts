import "server-only"

import { and, eq } from "drizzle-orm"

import { encryptJson } from "../crypto"
import { db, schema } from "../db"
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
  /** When the access token was last renewed, and last due a try (it's set when a token is saved). */
  tokenRefreshedAt?: string | null
  tokenCheckedAt?: string
  tokenExpiresAt?: string | null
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

/** The fields RelayDesk handles, as listed in the setup guide. */
const WEBHOOK_FIELDS = "messages,messaging_postbacks,messaging_seen,message_reactions"

/** Turns on webhook notifications for the account: the "Webhook Subscription" switch in the App Dashboard. */
export async function subscribeInstagramAccount(igUserId: string, accessToken: string) {
  return graph<{ success?: boolean }>(`${igUserId}/subscribed_apps`, {
    base: INSTAGRAM_GRAPH_URL,
    token: accessToken,
    authInQuery: true,
    method: "POST",
    query: { subscribed_fields: WEBHOOK_FIELDS },
  })
}

const DAY = 86_400_000

/**
 * Instagram access tokens stop working 60 days after they're made unless they're renewed, which
 * Meta allows once a token is a day old. Renews a week after the last renewal, trying once a day.
 */
export async function refreshInstagramToken(inbox: InboxRow) {
  const config = inbox.config as unknown as InstagramConfig
  const now = Date.now()
  if (now - Date.parse(config.tokenCheckedAt ?? "1970-01-01") < DAY) return "not_due"
  if (config.tokenRefreshedAt && now - Date.parse(config.tokenRefreshedAt) < 7 * DAY) return "not_due"
  const secrets = inboxSecrets<InstagramSecrets>(inbox)
  if (!secrets.accessToken) return "not_due"
  const checkedAt = new Date(now).toISOString()
  // Only touch the inbox if nobody saved a new token in the meantime.
  const unchanged = and(eq(schema.inboxes.id, inbox.id), eq(schema.inboxes.secrets, inbox.secrets))
  try {
    const result = await graph<{ access_token: string; expires_in?: number }>("refresh_access_token", {
      base: INSTAGRAM_GRAPH_URL,
      token: secrets.accessToken,
      authInQuery: true,
      unversioned: true,
      query: { grant_type: "ig_refresh_token" },
    })
    if (!result?.access_token) throw new Error("Instagram didn't send a new token")
    const expiresAt = result.expires_in ? new Date(now + result.expires_in * 1000).toISOString() : null
    await db
      .update(schema.inboxes)
      .set({
        secrets: encryptJson({ ...secrets, accessToken: result.access_token }),
        config: { ...inbox.config, tokenRefreshedAt: checkedAt, tokenCheckedAt: checkedAt, tokenExpiresAt: expiresAt },
      })
      .where(unchanged)
    return "refreshed"
  } catch (error) {
    console.warn(`[instagram] couldn't renew the token for inbox ${inbox.id}:`, error instanceof Error ? error.message : error)
    await db.update(schema.inboxes).set({ config: { ...inbox.config, tokenCheckedAt: checkedAt } }).where(unchanged)
    return "failed"
  }
}
