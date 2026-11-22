---
title: Team and roles
sidebarTitle: Team
description: Invite teammates, choose who's an admin and who's an agent, group people into teams, and remove people who leave.
keywords: users, members, invite, roles, permissions, admin, agent, teams, groups, remove user, offboarding
---

Everyone who answers customers has their own account in your workspace, with one of two roles: **admin** or **agent**. Admins manage people in **Settings → Team members**, and group them into teams in **Settings → Teams**.

## Roles {#roles}

**Agents** answer conversations in the inboxes they're members of. **Admins** can do everything agents can, in every inbox, and also run the workspace.

| | Agent | Admin |
| --- | --- | --- |
| Conversations | In the inboxes they're a member of: reply, write notes, assign, label, snooze, resolve, run macros, start email and WhatsApp conversations. | The same, in every inbox. |
| Customers | Customers who have written to their inboxes, plus customers with no conversations yet. Add, edit, note, merge, block, and export the ones they can see. | Every customer. Also **Import** a CSV file and **Delete** customers. |
| Analytics and Reports | Figures for their inboxes. | Everything. |
| Macros | Their own personal macros, and the shared ones. | Also create, change and delete shared macros. |
| Help center | Link published articles in replies. | Write and publish articles, manage categories and settings. |
| Settings | **Profile**, **Notifications** and **Macros**. | Also **General**, **Business hours**, **Inboxes**, **Team members**, **Teams**, **Labels**, **Saved replies**, **Rules**, **SLA policies** and **API & webhooks**. |
| SLA alerts | When one of their conversations misses a target. | When any conversation does. |

Agents don't see the admin-only pages in the sidebar or in Settings. An agent who opens a conversation, customer or link from an inbox they aren't in is told they don't have access.

Which inboxes someone is in is set per inbox, under **Who works in this inbox** in **Settings → Inboxes**. Only an inbox's members are picked by [auto-assignment](/docs/inbox/assignment) there. Admins see every inbox and can be assigned anywhere, but auto-assignment only gives them conversations in inboxes they're a member of.

## Invite people {#invite}

:::steps
### Create the invite

In **Settings → Team members**, choose **Invite people**. Enter their **Email** and pick a **Role**: *Agent: answers conversations in their inboxes* or *Admin: also manages settings, inboxes and people*. Choose **Create invite**.

### Send it

If this RelayDesk can send email, they get an invitation from you straight away, and you're shown the link too. If not, you're shown the link to send them yourself: *Send this link to them. It works once and expires in 7 days.*

### They join

The link asks them to set their name and a password (at least 8 characters). Someone who already has a RelayDesk account signs in with their password instead, and someone already signed in with that address joins straight away. They land in the inbox, as a member of **every inbox** in the workspace.
:::

Good to know:

- An invite is for one email address, works once and lasts 7 days. Waiting invites are listed under **Pending invites**, where **Revoke** cancels one.
- Inviting the same address again replaces the earlier invite, whose link stops working.
- You can't invite someone who's already in the workspace: *They're already in this workspace.*
- New members are in every inbox, so take them out of the ones they shouldn't see in **Settings → Inboxes**.
- Whether invitations are emailed depends on outgoing email being set up on the server. See [Environment variables](/docs/self-hosting/environment#email).

## Change someone's role {#change-role}

In **Settings → Team members**, use the **Agent** or **Admin** menu on their row. It takes effect immediately. Two limits keep a workspace manageable: you can't change your own role (*Ask another admin to change your own role.*), and the last admin can't become an agent (*A workspace needs at least one admin.*).

## Teams {#teams}

Teams group people who handle the same kind of conversation, like Mlima Coffee's **Orders & delivery**, **Billing** and **Wholesale**. They're optional, and become useful once more than a few people answer.

To make one, open **Settings → Teams** and choose **New team**:

- **Name**, up to 60 characters, unique in the workspace.
- **Description**, optional, shown in the list.
- **Assign this team's conversations automatically**, on by default.
- **Members**: tick the people in it. Someone can be in several teams.

A conversation has at most one team. It gets one from its inbox's **Route to team** setting in **Settings → Inboxes**; from a [rule](/docs/automation/rules) or [macro](/docs/inbox/macros) with **Move to team**; through the [API](/docs/api/conversations/update); or from a teammate choosing one in the conversation. Teams also filter the inbox and the [satisfaction report](/docs/insights/satisfaction#report).

When a conversation with a team is auto-assigned, auto-assignment only picks people who are in both the team and the inbox. With the team's **Assign this team's conversations automatically** off, its conversations aren't assigned automatically at all: they wait unassigned in the team's view for one of its members to take them.

Deleting a team takes it off its conversations; their messages and everything else stay.

## Availability

Each person sets their own status from the status menu at the top of the page (or their name at the bottom of the sidebar): **Online** (*New conversations can be assigned to you*), **Busy** (*Keep your conversations, but no new ones*) or **Offline** (*Nothing new is assigned to you*). Auto-assignment only picks people who are online and have RelayDesk open. **Settings → Team members** shows each person's status, or when they were last seen.

## Reset someone's password {#reset-password}

If a teammate is locked out and email isn't set up, choose **Reset password** on their row in **Settings → Team members**. You get a link to send them directly: it works once and expires in an hour. Setting a new password with it signs them out of every device. See [Security](/docs/workspace/security#passwords).

## Remove someone {#remove}

There's no separate deactivate option: when someone leaves, remove them. Choose the bin icon on their row and **Remove**. Straight away:

- They lose access to this workspace and are signed out of it on every device.
- Their open, pending and snoozed conversations go back to **Unassigned**. Resolved ones keep them as the assignee.
- They're taken out of every inbox and team.
- Their personal macros and folders are deleted.

Their messages, notes and history stay. Their replies show as *Former teammate* in conversations, their row disappears from [Reports](/docs/insights/reports), and their work still counts in the **Whole team** totals. You can't remove yourself, or the last admin.

Their RelayDesk account itself isn't deleted, since it may belong to other workspaces. To bring someone back, invite them again; they sign in with their old password.

## Related

:::cards
- icon:user-check [Assignment](/docs/inbox/assignment): How auto-assignment picks people from inboxes and teams.
- icon:settings [Workspace settings](/docs/workspace/settings): Everything an admin can set up.
- icon:shield-lock [Security](/docs/workspace/security): Passwords, sessions and sign-in limits.
:::
