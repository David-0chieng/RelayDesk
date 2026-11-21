import "server-only"

import { forbidden } from "../api"

/**
 * The shared demo keeps everything working except what could reach real people or lock other
 * visitors out: sending email, changing who can sign in, and connecting real channel accounts.
 */
export function blockInDemo(workspace: { demo: boolean }, message: string) {
  if (workspace.demo) throw forbidden(message)
}

export const DEMO_LIMITS = {
  profile: "Names, titles and photos can't be changed in the demo. Availability and notification settings still work.",
  password: "The demo password can't be changed, so it keeps working for everyone.",
  invites: "Invites are turned off in the demo because they send email. Create your own workspace to invite your team.",
  members: "Team members and roles can't be changed in the demo.",
  resetLinks: "Password reset links are turned off in the demo.",
  rename: "The demo workspace can't be renamed.",
  channels: "Connecting WhatsApp, email, Messenger or Instagram is turned off in the demo. Create your own workspace to connect real accounts.",
  deleteInbox: "Inboxes can't be deleted in the demo.",
  webhooks: "Webhooks are turned off in the demo because they send data to other servers. Create your own workspace to try them.",
}
