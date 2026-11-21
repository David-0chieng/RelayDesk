import "server-only"

import type { ConversationStatus, MessageStatus, Priority } from "@/lib/shared/types"

import { DEMO_ACCOUNTS, DEMO_EMAIL_DOMAIN } from "./accounts"

/**
 * Everything the demo workspace is made of. Mlima Coffee is a fictional Nairobi roaster that sells
 * beans online, by subscription and wholesale; the same company the developer docs use. Customer
 * addresses use example.com/.net/.org and the team uses `.example`, so none of it can reach anyone.
 */

export type AgentKey = "wanjiru" | "baraka" | "achieng" | "faith" | "kevin"
export type TeamKey = "orders" | "billing" | "wholesale"
export type InboxKey = "web" | "email" | "whatsapp" | "instagram" | "messenger"
export type LabelKey = "billing" | "delivery" | "wholesale" | "refund" | "vip" | "feedback" | "subscription" | "website"
export type SlaKey = "standard" | "wholesale"
export type RuleKey = "wholesale" | "refunds" | "weekend" | "urgent" | "bounces" | "holiday"

export const SITE = `https://${DEMO_EMAIL_DOMAIN}`

export const WORKSPACE_NAME = "Mlima Coffee"
export const TIMEZONE = "Africa/Nairobi"

const day = (dayOfWeek: number, open: boolean, start = "08:00", end = "18:00") => ({ day: dayOfWeek, open, start, end })

export const SETTINGS = {
  businessHours: {
    enabled: true,
    days: [day(0, false), day(1, true), day(2, true), day(3, true), day(4, true), day(5, true), day(6, true, "09:00", "14:00")],
  },
  awayMessage: {
    enabled: true,
    text: "Thanks for writing to Mlima Coffee! We're offline right now. We're around Monday to Friday 8am–6pm and Saturday 9am–2pm (Nairobi time), and we'll reply as soon as we're back.",
  },
  greeting: { enabled: false, text: "Habari! Thanks for getting in touch. Someone from the team will be with you in a few minutes." },
  csat: { enabled: true, question: "How would you rate the help you got today?" },
  autoAssign: { enabled: true, maxOpenPerAgent: 15 },
  autoResolve: {
    enabled: false,
    afterHours: 72,
    message: "We're closing this conversation since we haven't heard back. Reply any time to pick it up again.",
  },
  helpCenter: {
    enabled: true,
    title: "Mlima Coffee help center",
    intro: "Deliveries, subscriptions, payments and how to brew a better cup at home.",
    accentColor: "#a0522d",
  },
}

/* ───────────────────────────── Team ───────────────────────────── */

export interface Teammate {
  name: string
  email: string
  jobTitle: string
  role: "admin" | "agent"
  availability: "online" | "busy" | "offline"
  /** Minutes since they were last active. */
  lastSeen: number
  /** Only the two demo accounts can sign in; the rest have a password hash that never matches. */
  login: boolean
}

export const TEAMMATES: Record<AgentKey, Teammate> = {
  wanjiru: { ...DEMO_ACCOUNTS.admin, availability: "online", lastSeen: 1, login: true },
  baraka: { ...DEMO_ACCOUNTS.agent, availability: "online", lastSeen: 1, login: true },
  achieng: { name: "Achieng Odhiambo", email: `achieng@${DEMO_EMAIL_DOMAIN}`, jobTitle: "Wholesale accounts", role: "agent", availability: "busy", lastSeen: 3, login: false },
  faith: { name: "Faith Njeri", email: `faith@${DEMO_EMAIL_DOMAIN}`, jobTitle: "Billing and subscriptions", role: "agent", availability: "online", lastSeen: 2, login: false },
  kevin: { name: "Kevin Mwangi", email: `kevin@${DEMO_EMAIL_DOMAIN}`, jobTitle: "Weekend support", role: "agent", availability: "offline", lastSeen: 60 * 26, login: false },
}

export const TEAMS: Record<TeamKey, { name: string; description: string; members: AgentKey[] }> = {
  orders: { name: "Orders & delivery", description: "Where's my order, missed riders and address changes.", members: ["baraka", "kevin", "wanjiru"] },
  billing: { name: "Billing", description: "M-Pesa and card payments, refunds, receipts and eTIMS invoices.", members: ["faith", "wanjiru"] },
  wholesale: { name: "Wholesale", description: "Cafés, offices and hotels we supply every week.", members: ["achieng", "wanjiru"] },
}

/* ───────────────────────────── Channels ───────────────────────────── */

export interface InboxSeed {
  name: string
  channel: "widget" | "email" | "whatsapp" | "messenger" | "instagram"
  members: AgentKey[]
  autoAssign: boolean
  config: Record<string, unknown>
  /**
   * Names of the credentials a real inbox of this kind keeps. Each build fills them with fresh random
   * values: the demo never talks to Meta or a mail server, and nobody can sign requests for it.
   */
  secrets: string[]
}

const ALL: AgentKey[] = ["wanjiru", "baraka", "achieng", "faith", "kevin"]

export const INBOXES: Record<InboxKey, InboxSeed> = {
  web: {
    name: "Website chat",
    channel: "widget",
    members: ALL,
    autoAssign: true,
    config: {
      color: "#8b4a24",
      title: "Habari 👋",
      subtitle: "We usually reply in a few minutes.",
      welcome: "Questions about an order, your subscription or which beans to try? Ask away.",
      replyTime: "minutes",
      preChat: { enabled: true, requireEmail: true, message: "Leave your email so we can follow up if you have to go." },
      allowedOrigins: [],
      position: "right",
      identity: { enabled: false, required: false },
    },
    secrets: [],
  },
  email: {
    name: "Support email",
    channel: "email",
    members: ALL,
    autoAssign: false,
    config: {
      emailAddress: `hello@${DEMO_EMAIL_DOMAIN}`,
      displayName: "Mlima Coffee",
      smtp: { host: `smtp.${DEMO_EMAIL_DOMAIN}`, port: 587, secure: false, user: `hello@${DEMO_EMAIL_DOMAIN}` },
      imap: { enabled: false, host: `imap.${DEMO_EMAIL_DOMAIN}`, port: 993, secure: true, user: `hello@${DEMO_EMAIL_DOMAIN}`, mailbox: "INBOX" },
      signature: "Mlima Coffee · Roasted in Nairobi\nmlimacoffee.example",
    },
    secrets: ["smtpPassword", "imapPassword"],
  },
  whatsapp: {
    name: "WhatsApp",
    channel: "whatsapp",
    members: ALL,
    autoAssign: true,
    config: { phoneNumberId: "104729384756102", wabaId: "112093847561029", displayPhoneNumber: "+254 709 482 100", verifiedName: "Mlima Coffee" },
    secrets: ["accessToken", "appSecret", "verifyToken"],
  },
  instagram: {
    name: "Instagram",
    channel: "instagram",
    members: ["wanjiru", "baraka", "kevin"],
    autoAssign: false,
    config: { igUserId: "17841452093847561", username: "mlimacoffee", humanAgentTag: false },
    secrets: ["accessToken", "appSecret", "verifyToken"],
  },
  messenger: {
    name: "Facebook Messenger",
    channel: "messenger",
    members: ["wanjiru", "baraka", "kevin"],
    autoAssign: false,
    config: { pageId: "104938475610294", pageName: "Mlima Coffee", humanAgentTag: true },
    secrets: ["pageAccessToken", "appSecret", "verifyToken"],
  },
}

/** What the WhatsApp templates picker shows in the demo, instead of asking Meta. */
export const WHATSAPP_TEMPLATES = [
  {
    name: "order_update",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    body: "Hi {{1}}, your Mlima Coffee order {{2}} is on its way. Reply to this message if you have any questions.",
    params: 2,
  },
  {
    name: "follow_up",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    body: "Hi {{1}}, it's Mlima Coffee following up on your message. Reply here and we'll pick it up from where we left off.",
    params: 1,
  },
  {
    name: "payment_reminder",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    body: "Hi {{1}}, your subscription payment of {{2}} didn't go through. Reply PAY and we'll send a new M-Pesa prompt.",
    params: 2,
  },
  {
    name: "new_harvest",
    language: "en",
    category: "MARKETING",
    status: "APPROVED",
    body: "The new Kirinyaga AA harvest has landed ☕ Order this week and get free delivery in Nairobi. Reply STOP to opt out.",
    params: 0,
  },
]

/* ─────────────────────────── Labels, SLAs, replies ─────────────────────────── */

export const LABELS: Record<LabelKey, { name: string; color: string; description: string }> = {
  billing: { name: "billing", color: "#2563eb", description: "Payments, receipts and invoices" },
  delivery: { name: "delivery", color: "#0d9488", description: "Late, missed or changed deliveries" },
  wholesale: { name: "wholesale", color: "#7c3aed", description: "Café, office and hotel accounts" },
  refund: { name: "refund", color: "#dc2626", description: "Money going back to a customer" },
  vip: { name: "vip", color: "#9333ea", description: "Long-standing accounts and big orders" },
  feedback: { name: "feedback", color: "#16a34a", description: "Compliments, complaints and ideas" },
  subscription: { name: "subscription", color: "#ea580c", description: "Pauses, skips, switches and cancellations" },
  website: { name: "website", color: "#64748b", description: "Checkout, login and other site problems" },
}

export const SLA_POLICIES: Record<SlaKey, { name: string; description: string; first: number; next: number; resolution: number }> = {
  standard: { name: "Standard", description: "Every conversation, unless a rule picks something else.", first: 60, next: 240, resolution: 1440 },
  wholesale: { name: "Wholesale accounts", description: "Cafés and offices we supply every week.", first: 30, next: 120, resolution: 480 },
}

export const CANNED_RESPONSES: { shortCode: string; content: string; pinned?: boolean }[] = [
  { shortCode: "hi", content: "Hi {{contact.first_name | there}}, thanks for getting in touch! Give me a moment to look into this.", pinned: true },
  {
    shortCode: "delivery-times",
    content:
      "We deliver in Nairobi every weekday. Orders placed before 11am arrive the same day (KES 300, free over KES 4,000). Upcountry orders go by courier and take 1–2 working days (KES 450).",
    pinned: true,
  },
  { shortCode: "thanks", content: "Glad that's sorted, {{contact.first_name | there}}! Enjoy the coffee ☕", pinned: true },
  {
    shortCode: "grind",
    content:
      "A quick guide to grind size:\n• Espresso: fine\n• Moka pot: fine, like table salt\n• V60 or Aeropress: medium-fine, like sand\n• French press: coarse, like sea salt\nWhole beans stay fresh longest. If you don't have a grinder, pick your brewer at checkout and we'll grind it for you.",
  },
  {
    shortCode: "mpesa",
    content:
      "At checkout, choose M-Pesa and enter your number. You'll get a prompt on your phone to enter your PIN. If it doesn't show up within a minute, tell me and I'll send a fresh one.",
  },
  {
    shortCode: "refund",
    content: "I've started your refund. M-Pesa refunds arrive within 24 hours; card refunds take 5–7 working days to show on your statement.",
  },
  {
    shortCode: "pause",
    content: "You can pause, skip or change your subscription any time under Account → Subscription. Or tell me what you'd like and I'll do it for you now.",
  },
  {
    shortCode: "wholesale",
    content:
      "Thanks for your interest! Wholesale starts at 5 kg per delivery, delivered weekly in Nairobi at no charge, and new café accounts get barista training. What's the best email to send our price list to?",
  },
  {
    shortCode: "rider-late",
    content: "Sorry for the wait, {{contact.first_name | there}}. Our rider is running behind, but he's on his way and will call you about 10 minutes before he arrives.",
  },
  {
    shortCode: "decaf",
    content: "Our decaf is a Swiss Water coffee from Colombia, the only bean we don't source in Kenya. It's smooth and chocolatey: KES 1,250 for 250 g.",
  },
]

/* ─────────────────────────── Automation ─────────────────────────── */

export type Param = string | { label: LabelKey } | { team: TeamKey } | { agent: AgentKey } | { sla: SlaKey }

export interface RuleSeed {
  name: string
  description: string
  event: "conversation_created" | "message_created" | "conversation_updated" | "conversation_resolved"
  conditions: { attribute: string; operator: string; values: Param[]; join?: "and" | "or" }[]
  actions: { type: string; params: Param[] }[]
  enabled: boolean
  runCount: number
  /** Days since it last ran. */
  lastRun: number | null
}

export const RULES: Record<RuleKey, RuleSeed> = {
  wholesale: {
    name: "Route wholesale enquiries",
    description: "Anything that mentions wholesale goes to Achieng's team with the faster SLA.",
    event: "conversation_created",
    conditions: [
      { attribute: "message_content", operator: "contains", values: ["wholesale", "café supply", "office coffee"] },
      { attribute: "subject", operator: "contains", values: ["wholesale"], join: "or" },
    ],
    actions: [
      { type: "assign_team", params: [{ team: "wholesale" }] },
      { type: "add_label", params: [{ label: "wholesale" }] },
      { type: "apply_sla", params: [{ sla: "wholesale" }] },
    ],
    enabled: true,
    runCount: 23,
    lastRun: 0,
  },
  refunds: {
    name: "Tag refund requests",
    description: "Labels customer messages that ask for money back.",
    event: "message_created",
    conditions: [
      { attribute: "message_type", operator: "equal_to", values: ["incoming"] },
      { attribute: "message_content", operator: "contains", values: ["refund", "money back", "charged me twice", "double charge"], join: "and" },
    ],
    actions: [{ type: "add_label", params: [{ label: "refund" }] }],
    enabled: true,
    runCount: 41,
    lastRun: 0,
  },
  weekend: {
    name: "WhatsApp after hours goes to Kevin",
    description: "Kevin covers WhatsApp when the office is closed.",
    event: "conversation_created",
    conditions: [
      { attribute: "channel", operator: "equal_to", values: ["whatsapp"] },
      { attribute: "business_hours", operator: "equal_to", values: ["closed"], join: "and" },
    ],
    actions: [{ type: "assign_agent", params: [{ agent: "kevin" }] }],
    enabled: true,
    runCount: 37,
    lastRun: 2,
  },
  urgent: {
    name: "Raise priority on urgent wording",
    description: "Customers who say it's urgent get looked at first.",
    event: "message_created",
    conditions: [
      { attribute: "message_type", operator: "equal_to", values: ["incoming"] },
      { attribute: "message_content", operator: "contains", values: ["urgent", "asap", "immediately"], join: "and" },
    ],
    actions: [{ type: "change_priority", params: ["high"] }],
    enabled: true,
    runCount: 12,
    lastRun: 3,
  },
  bounces: {
    name: "Close bounced emails",
    description: "Delivery failure notices don't need a reply.",
    event: "conversation_created",
    conditions: [{ attribute: "contact_email", operator: "starts_with", values: ["mailer-daemon@", "postmaster@"] }],
    actions: [
      { type: "mute", params: [] },
      { type: "change_status", params: ["resolved"] },
    ],
    enabled: true,
    runCount: 6,
    lastRun: 9,
  },
  holiday: {
    name: "Public holiday auto-reply",
    description: "Turned on the evening before a public holiday.",
    event: "conversation_created",
    conditions: [{ attribute: "business_hours", operator: "equal_to", values: ["closed"] }],
    actions: [
      {
        type: "send_message",
        params: ["Hi {{contact.first_name | there}}, we're closed today for the public holiday. We'll reply first thing tomorrow, and orders placed today go out then too."],
      },
    ],
    enabled: false,
    runCount: 18,
    lastRun: 31,
  },
}

export const MACROS: { name: string; owner?: AgentKey; actions: { type: string; params: Param[] }[]; runCount: number; lastRun: number | null }[] = [
  {
    name: "Refund and close",
    actions: [
      { type: "add_label", params: [{ label: "refund" }] },
      {
        type: "send_message",
        params: [
          "I've started your refund, {{contact.first_name | there}}. M-Pesa refunds arrive within 24 hours; card refunds take 5–7 working days. Sorry again for the trouble.",
        ],
      },
      { type: "change_status", params: ["resolved"] },
    ],
    runCount: 17,
    lastRun: 1,
  },
  {
    name: "Hand over to Billing",
    actions: [
      { type: "assign_team", params: [{ team: "billing" }] },
      { type: "assign_agent", params: [{ agent: "faith" }] },
      { type: "add_note", params: ["Handing this to Billing: please check the M-Pesa statement and reply to the customer."] },
    ],
    runCount: 9,
    lastRun: 2,
  },
  {
    name: "New wholesale lead",
    actions: [
      { type: "assign_team", params: [{ team: "wholesale" }] },
      { type: "assign_agent", params: [{ agent: "achieng" }] },
      { type: "add_label", params: [{ label: "wholesale" }] },
      { type: "apply_sla", params: [{ sla: "wholesale" }] },
    ],
    runCount: 6,
    lastRun: 4,
  },
  {
    name: "Check back tomorrow",
    owner: "wanjiru",
    actions: [
      { type: "add_note", params: ["Following up on this tomorrow."] },
      { type: "snooze", params: ["24"] },
    ],
    runCount: 4,
    lastRun: 6,
  },
  {
    name: "Rider running late",
    owner: "baraka",
    actions: [
      { type: "add_label", params: [{ label: "delivery" }] },
      {
        type: "send_message",
        params: ["Sorry for the wait, {{contact.first_name | there}}. Our rider is running behind, but he's on his way and will call you about 10 minutes before he arrives."],
      },
      { type: "change_status", params: ["pending"] },
    ],
    runCount: 22,
    lastRun: 0,
  },
]

/** Saved folders in the sidebar. Values are inbox URL filters; objects are resolved to ids. */
export const FOLDERS: Record<"wanjiru" | "baraka", { name: string; filters: Record<string, Param> }[]> = {
  wanjiru: [
    { name: "VIP customers", filters: { label: { label: "vip" }, status: "all" } },
    { name: "Waiting longest", filters: { status: "open", sort: "waiting" } },
    { name: "Urgent", filters: { priority: "urgent" } },
  ],
  baraka: [
    { name: "My unread", filters: { view: "mine", unread: "1" } },
    { name: "Delivery issues", filters: { label: { label: "delivery" }, status: "open" } },
  ],
}

/* ───────────────────────────── Help center ───────────────────────────── */

export const KB_CATEGORIES = [
  { key: "orders", name: "Orders & delivery", slug: "orders-and-delivery", description: "Delivery areas, times and tracking." },
  { key: "subscriptions", name: "Subscriptions", slug: "subscriptions", description: "Pausing, skipping, switching and billing." },
  { key: "brewing", name: "Brewing guides", slug: "brewing-guides", description: "Grind sizes and recipes for the brewers you have at home." },
  { key: "payments", name: "Payments & refunds", slug: "payments-and-refunds", description: "M-Pesa, cards, receipts and refunds." },
  { key: "wholesale", name: "Wholesale", slug: "wholesale", description: "For cafés, restaurants, hotels and offices." },
] as const

export const KB_ARTICLES: {
  category: (typeof KB_CATEGORIES)[number]["key"]
  title: string
  slug: string
  views: number
  yes: number
  no: number
  /** Days ago; null for a draft. */
  published: number | null
  body: string
}[] = [
  {
    category: "orders",
    title: "Delivery areas, times and fees",
    slug: "delivery-areas-times-and-fees",
    views: 1284,
    yes: 96,
    no: 11,
    published: 140,
    body: `We deliver across Nairobi on weekdays, and everywhere else by courier.

## Nairobi

- **Order before 11am** and it arrives the same day, between 1pm and 7pm.
- Orders placed after 11am go out the next working day.
- Delivery is **KES 300**, and free on orders over KES 4,000.

Our riders call about 10 minutes before they arrive. If you miss them, message us on WhatsApp or the chat on our website and we'll put you on the next run.

## Outside Nairobi

Upcountry orders go with a courier from Monday to Thursday. Most towns get them in **1–2 working days**, and delivery is **KES 450**. You'll get a tracking number by SMS once the parcel has been handed over.

Thika and Kiambu get our own rider on Tuesdays and Fridays, for KES 350.

## Public holidays

We don't roast or deliver on public holidays. Orders placed on a holiday go out the next working day.`,
  },
  {
    category: "orders",
    title: "Where's my order?",
    slug: "wheres-my-order",
    views: 902,
    yes: 71,
    no: 9,
    published: 133,
    body: `Every order has a number that starts with **MC-**. You'll find it in your confirmation email and SMS.

1. Open **Account → Orders** on our website and choose the order. It shows whether it's being roasted, packed or out for delivery.
2. Upcountry orders show the courier's tracking number once the parcel has been handed over.
3. If a Nairobi order hasn't arrived by 7pm on its delivery day, message us. We can see where the rider is.

> Won't be home? Add a note at checkout, like "leave it with the guard", and the rider will follow it.`,
  },
  {
    category: "subscriptions",
    title: "Pause, skip or change your subscription",
    slug: "pause-skip-or-change-your-subscription",
    views: 655,
    yes: 58,
    no: 4,
    published: 120,
    body: `You're never locked in. Everything below takes effect from your next delivery.

## Skip one delivery

Go to **Account → Subscription** and choose **Skip next delivery**. You won't be charged for the month you skip.

## Pause for a while

Travelling? Choose **Pause** and pick how many weeks, up to 12. The subscription starts again on its own, and we'll send you a reminder a few days before.

## Switch coffees or sizes

Choose **Change coffee** to swap beans, grind or bag size. If the price changes, your next charge changes with it.

## Cancel

Choose **Cancel subscription**. There's no fee and no notice period. Anything we've already started roasting for you will still arrive.`,
  },
  {
    category: "subscriptions",
    title: "How subscription billing works",
    slug: "how-subscription-billing-works",
    views: 310,
    yes: 22,
    no: 5,
    published: 96,
    body: `Subscriptions are charged on the same day each month (every two weeks on fortnightly plans), two days before we roast your coffee.

- **M-Pesa:** you get a payment prompt on your phone. If it isn't paid within 24 hours we try once more, then pause the subscription until it's paid.
- **Card:** you're charged automatically. If a payment fails, we retry once the next day.

Every receipt is under **Account → Orders → Receipts**. Need your company name or KRA PIN on them? Add it under **Account → Billing details** and every new receipt will include it.`,
  },
  {
    category: "brewing",
    title: "Which grind should I choose?",
    slug: "which-grind-should-i-choose",
    views: 1530,
    yes: 140,
    no: 6,
    published: 150,
    body: `Grind size changes how your coffee tastes more than anything else. Too fine and it turns bitter; too coarse and it tastes thin and sour.

| Brewer | Grind | Feels like |
| --- | --- | --- |
| Espresso machine | Fine | Flour, but slightly gritty |
| Moka pot | Fine | Table salt |
| V60 or other pour-over | Medium-fine | Sand |
| Aeropress | Medium-fine | Sand |
| Drip machine | Medium | Coarse sand |
| French press | Coarse | Sea salt |

If you have a grinder, buy whole beans: they stay fresh for weeks longer than ground coffee. If you don't, choose your brewer at checkout and we'll grind to match on the day we ship.`,
  },
  {
    category: "brewing",
    title: "Brewing with a V60",
    slug: "brewing-with-a-v60",
    views: 811,
    yes: 77,
    no: 3,
    published: 88,
    body: `This is the recipe we use at the roastery for filter coffees like Kirinyaga AA and Nyeri Peaberry.

**You'll need** 15 g of coffee ground medium-fine, 250 ml of water just off the boil (about 94°C), a paper filter, and a scale if you have one.

1. Rinse the paper filter with hot water and pour that water away. It takes away the papery taste and warms your cup.
2. Add the coffee and make a small dip in the middle.
3. Pour about 40 ml of water to wet all the grounds, then wait 30 seconds while it "blooms".
4. Pour the rest slowly in small circles, keeping the water level steady, until you reach 250 ml.
5. It should finish dripping at around 3 minutes.

**Too bitter?** Grind a little coarser. **Sour or watery?** Grind a little finer.`,
  },
  {
    category: "payments",
    title: "Paying with M-Pesa",
    slug: "paying-with-m-pesa",
    views: 748,
    yes: 61,
    no: 12,
    published: 128,
    body: `At checkout, choose **M-Pesa** and enter the number you want to pay from. You'll get a prompt on that phone asking for your M-Pesa PIN.

## The prompt didn't show up

- Make sure your phone is unlocked and has signal. The prompt expires after about a minute.
- Choose **Resend prompt** on the checkout page.
- Still nothing? Message us with your order number and we'll send one from our side.

## I paid, but the order still says pending

This happens when a payment arrives after the checkout has timed out. Send us the M-Pesa confirmation code (it looks like QJK4X8N2QD) and we'll match it to your order. Your money isn't lost.`,
  },
  {
    category: "payments",
    title: "Refunds and damaged orders",
    slug: "refunds-and-damaged-orders",
    views: 402,
    yes: 30,
    no: 7,
    published: 101,
    body: `If something arrives damaged or wrong, or doesn't arrive at all, tell us within 7 days and we'll replace it or refund you, whichever you prefer. A photo helps but isn't required.

## How long refunds take

- **M-Pesa:** within 24 hours. You'll get a message from MLIMA COFFEE.
- **Card:** 5–7 working days, depending on your bank.

We can't take back opened bags you simply didn't enjoy, but tell us anyway. We'll suggest something you might like better.`,
  },
  {
    category: "wholesale",
    title: "Wholesale for cafés and offices",
    slug: "wholesale-for-cafes-and-offices",
    views: 233,
    yes: 18,
    no: 1,
    published: 75,
    body: `We supply cafés, restaurants, hotels and offices across Nairobi and beyond.

- **Minimum order:** 5 kg per delivery.
- **Delivery:** weekly, and free within Nairobi.
- **Pricing:** depends on volume. Email wholesale@mlimacoffee.example for the current price list.
- **Training:** new café accounts get two barista training sessions on site, and a refresher whenever you hire new staff.
- **Equipment:** we can lend grinders on 12-month agreements.

The easiest way to start is a cupping at our roastery on Ngong Road, where you and your team can taste the whole range. Message us to book a morning.`,
  },
  {
    category: "brewing",
    title: "Meet the farmers behind Kirinyaga AA",
    slug: "meet-the-farmers-behind-kirinyaga-aa",
    views: 0,
    yes: 0,
    no: 0,
    published: null,
    body: `Our Kirinyaga AA comes from smallholder farmers who deliver their cherries to a cooperative factory on the slopes of Mt Kenya.

Draft: add photos from the last visit and the quote from the factory manager.`,
  },
]

/* ─────────────────────────── Live conversations ─────────────────────────── */

export interface CustomerSeed {
  name: string
  email?: string
  phone?: string
  identifier?: string
  company?: string
  location?: string
  attributes?: Record<string, string>
  /** Signed-in website visitor (verified identity). */
  verified?: boolean
  note?: { by: AgentKey; text: string; daysAgo: number }
  /** Days since they became a contact. */
  since: number
}

export const CUSTOMERS = {
  amina: {
    name: "Amina Hassan",
    email: "amina@example.com",
    phone: "+254712345678",
    identifier: "4821",
    company: "Kahawa Roasters",
    location: "Nairobi, Kenya",
    attributes: { plan: "wholesale", accountManager: "Baraka" },
    verified: true,
    note: { by: "baraka", text: "Prefers deliveries before 10am.", daysAgo: 41 },
    since: 290,
  },
  brian: { name: "Brian Ochieng", email: "brian.ochieng@example.com", location: "Kileleshwa, Nairobi", since: 2 },
  nkatha: { name: "Nkatha Mugo", email: "nkatha.m@example.net", location: "Kilimani, Nairobi", since: 0 },
  daniel: { name: "Daniel Kiprop", email: "dkiprop@example.org", phone: "+254722904117", location: "Eldoret", since: 1 },
  grace: { name: "Grace Wambui", email: "grace.wambui@example.com", location: "Ruaka", since: 1 },
  moses: {
    name: "Moses Kariuki",
    email: "moses@baobabcafe.example",
    phone: "+254733118240",
    company: "Baobab Café",
    location: "Kilimani, Nairobi",
    note: { by: "achieng", text: "Three branches: Kilimani, Karen, and Ruaka opening soon. Uses ~40 kg/month.", daysAgo: 0 },
    since: 0,
  },
  peter: {
    name: "Peter Njoroge",
    email: "peter.njoroge@example.com",
    identifier: "3307",
    location: "South B, Nairobi",
    attributes: { plan: "Nyeri Peaberry, 1 kg monthly", customerSince: "2023" },
    since: 410,
  },
  sarah: {
    name: "Sarah Mutua",
    email: "accounts@nyotadental.example",
    company: "Nyota Dental Clinic",
    location: "Upper Hill, Nairobi",
    attributes: { plan: "Office, 6 kg monthly", kraPin: "P051467289Q" },
    since: 180,
  },
  hassan: { name: "Hassan Abdallah", email: "h.abdallah@example.net", phone: "+254711560398", location: "Nyali, Mombasa", since: 9 },
  lucy: {
    name: "Lucy Wairimu",
    email: "lucy.wairimu@example.org",
    identifier: "2950",
    location: "Lavington, Nairobi",
    attributes: { plan: "Kirinyaga AA, 500 g monthly" },
    since: 230,
  },
  joseph: { name: "Joseph Mwangi", phone: "+254798223104", location: "Thika", since: 0 },
  mercy: { name: "Mercy Chebet", phone: "+254740618552", location: "Westlands, Nairobi", since: 3 },
  omar: { name: "Omar Farah", phone: "+254726480931", location: "Eastleigh, Nairobi", since: 60 },
  shiko: { name: "Shiko Kamande", location: "Nairobi", since: 0 },
  tobias: { name: "Tobias Onyango", location: "Nairobi", since: 4 },
  esther: { name: "Esther Atieno", location: "Kisumu", since: 5 },
  tom: {
    name: "Tom Otieno",
    email: "tom.otieno@example.com",
    identifier: "4410",
    location: "Karen, Nairobi",
    attributes: { plan: "Mlima Espresso, 1 kg monthly" },
    note: { by: "faith", text: "Double charge on renewal (card retry). Watch next month's charge.", daysAgo: 0 },
    since: 200,
  },
  lilian: { name: "Lilian Achola", email: "lilian.achola@kilelehotel.example", company: "Kilele Hotel", location: "Nanyuki", since: 0 },
  ian: { name: "Ian Wekesa", email: "ian.wekesa@example.net", location: "Rongai", since: 0 },
  ruth: {
    name: "Ruth Nyambura",
    email: "ruth.nyambura@example.com",
    location: "Westlands, Nairobi",
    attributes: { plan: "Mlima Espresso, 500 g fortnightly" },
    since: 150,
  },
  collins: { name: "Collins Barasa", phone: "+254757203846", location: "Kakamega", since: 0 },
  linda: { name: "Linda Auma", location: "Nairobi", since: 0 },
} satisfies Record<string, CustomerSeed>

export type CustomerKey = keyof typeof CUSTOMERS

export interface Line {
  /** Minutes before the demo was built. */
  ago: number
  /** A teammate, the customer, or "auto" for automatic messages (surveys). */
  from: AgentKey | "customer" | "auto"
  text: string
  /** Private note, or a line in the activity log. Notes can mention teammates as @wanjiru. */
  kind?: "note" | "activity"
  /** Who caused an activity line: a teammate or an automation rule. Empty for RelayDesk itself. */
  by?: AgentKey | RuleKey
}

export interface LiveConversation {
  customer: CustomerKey
  inbox: InboxKey
  subject?: string
  status: ConversationStatus
  /** Hours from now, rounded to the hour. Activity lines can show it as {snooze}. */
  snoozeHours?: number
  priority?: Priority
  assignee?: AgentKey
  team?: TeamKey
  labels?: LabelKey[]
  sla?: SlaKey
  /** Customer messages nobody has opened yet. */
  unread?: number
  csat?: { rating: number; comment: string }
  page?: { url: string; title: string; browser: string; referrer?: string }
  /** Overrides the default "read" for WhatsApp/Messenger/Instagram replies. */
  replyStatus?: MessageStatus
  lines: Line[]
}

export const LIVE: LiveConversation[] = [
  {
    customer: "amina",
    inbox: "web",
    status: "open",
    priority: "high",
    assignee: "wanjiru",
    labels: ["vip"],
    sla: "standard",
    unread: 1,
    page: { url: `${SITE}/account/orders`, title: "Your orders · Mlima Coffee", browser: "Chrome on Android" },
    lines: [
      { ago: 26, from: "customer", text: "Hi! Our café is closing on Tuesdays from next month, so the weekly beans delivery needs to move." },
      { ago: 26, from: "auto", kind: "activity", text: "Assigned to Wanjiru Kamau automatically" },
      { ago: 21, from: "wanjiru", text: "Hi Amina! No problem at all. We're in Kilimani on Mondays, Wednesdays and Fridays. Which works best for you?" },
      { ago: 20, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau set the priority to High" },
      { ago: 20, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau added label vip" },
      { ago: 4, from: "customer", text: "Can I change the delivery day to Friday? Same time, before 10am if possible 🙏" },
    ],
  },
  {
    customer: "brian",
    inbox: "web",
    status: "open",
    priority: "medium",
    assignee: "baraka",
    labels: ["delivery"],
    sla: "standard",
    unread: 1,
    page: { url: `${SITE}/track?order=MC-20931`, title: "Track your order · Mlima Coffee", browser: "Safari on iPhone" },
    lines: [
      { ago: 132, from: "customer", text: "Hello, I ordered 2 bags yesterday (MC-20931) and it said delivery today. Still nothing and no call from the rider" },
      { ago: 132, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      { ago: 124, from: "baraka", text: "Hi Brian, sorry about this. Let me check with the rider. Which area are you in?" },
      { ago: 122, from: "customer", text: "Kileleshwa, Othaya Road. Opposite the big church" },
      { ago: 117, from: "baraka", kind: "note", text: "Rider says his bike broke down in Lavington, he's about 40 min out. @wanjiru ok to refund the KES 300 delivery fee on this one?" },
      { ago: 109, from: "wanjiru", kind: "note", text: "Yes, go ahead. And put a free 250 g sample in his next order." },
      {
        ago: 106,
        from: "baraka",
        text: "Thanks for waiting, Brian. The rider's bike broke down on the way and he's about 40 minutes out. I've refunded the KES 300 delivery fee to your M-Pesa, so you'll get a message from us shortly. Really sorry for the delay.",
      },
      { ago: 105, from: "baraka", kind: "activity", by: "baraka", text: "Baraka Otieno added label delivery" },
      { ago: 96, from: "customer", text: "Ok sawa. Thanks for the update" },
      { ago: 5, from: "customer", text: "He's here now. The coffee smells amazing 😄" },
    ],
  },
  {
    customer: "nkatha",
    inbox: "web",
    status: "open",
    assignee: "baraka",
    sla: "standard",
    unread: 1,
    page: { url: `${SITE}/shop`, title: "Shop · Mlima Coffee", browser: "Safari on iPhone", referrer: "https://www.instagram.com/" },
    lines: [
      { ago: 3, from: "customer", text: "Hi, do you have decaf? My husband can't do caffeine after lunch 😅" },
      { ago: 3, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      { ago: 2, from: "wanjiru", kind: "note", text: "@baraka she came from the Instagram post. The decaf is back in stock since this morning." },
    ],
  },
  {
    customer: "daniel",
    inbox: "web",
    status: "pending",
    assignee: "faith",
    team: "billing",
    labels: ["billing"],
    sla: "standard",
    page: { url: `${SITE}/checkout/payment`, title: "Payment · Mlima Coffee", browser: "Chrome on Windows" },
    lines: [
      { ago: 1630, from: "customer", text: "I paid with M-Pesa but the site still says payment pending. Code SFK3X8N2QD" },
      { ago: 1630, from: "auto", kind: "activity", text: "Assigned to Faith Njeri automatically" },
      {
        ago: 1611,
        from: "faith",
        text: "Hi Daniel, thanks for the code. I can see KES 2,350 from your number. It came in a couple of minutes after the checkout timed out, so the order didn't pick it up. I've matched it by hand. Is your order number MC-20877?",
      },
      { ago: 1610, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri moved this to the Billing team" },
      { ago: 1610, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri added label billing" },
      { ago: 1609, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri marked this as pending (waiting on the customer)" },
    ],
  },
  {
    customer: "grace",
    inbox: "web",
    status: "resolved",
    assignee: "baraka",
    sla: "standard",
    csat: { rating: 5, comment: "Super helpful, thank you Baraka!" },
    page: { url: `${SITE}/shop/kirinyaga-aa`, title: "Kirinyaga AA · Mlima Coffee", browser: "Chrome on Android" },
    lines: [
      { ago: 1395, from: "customer", text: "What grind should I pick for a French press? First time buying beans instead of ground 🙈" },
      { ago: 1395, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      {
        ago: 1391,
        from: "baraka",
        text: 'Go coarse, about like sea salt. If you don\'t have a grinder yet, pick "Coarse (French press)" at checkout and we\'ll grind it for you.\n\nA good start: 30 g of coffee to 450 ml of water just off the boil. Steep for 4 minutes, then press slowly.',
      },
      { ago: 1388, from: "customer", text: "Perfect, thank you!! Ordering the Kirinyaga now" },
      { ago: 1386, from: "baraka", kind: "activity", by: "baraka", text: "Baraka Otieno resolved this conversation" },
      { ago: 1386, from: "auto", text: "{csat}" },
    ],
  },
  {
    customer: "moses",
    inbox: "email",
    subject: "Wholesale pricing for our 3 branches",
    status: "open",
    priority: "medium",
    assignee: "achieng",
    team: "wholesale",
    labels: ["wholesale"],
    sla: "wholesale",
    unread: 1,
    lines: [
      {
        ago: 340,
        from: "customer",
        text: "Hi Mlima team,\n\nWe run Baobab Café in Kilimani and Karen, and we're opening a third branch in Ruaka soon. Between them we go through about 40 kg of espresso a month, and we're looking at changing roasters.\n\nCould you send your wholesale price list and minimum order? We'd also like to know if you offer barista training for new staff, and whether you can lend us a grinder.\n\nThanks,\nMoses Kariuki\nOperations, Baobab Café",
      },
      { ago: 340, from: "auto", kind: "activity", by: "wholesale", text: "Automation “Route wholesale enquiries” moved this to the Wholesale team" },
      { ago: 340, from: "auto", kind: "activity", by: "wholesale", text: "Automation “Route wholesale enquiries” added label wholesale" },
      { ago: 340, from: "auto", kind: "activity", by: "wholesale", text: "Automation “Route wholesale enquiries” applied an SLA policy" },
      { ago: 338, from: "auto", kind: "activity", text: "Assigned to Achieng Odhiambo automatically" },
      {
        ago: 262,
        from: "achieng",
        text: "Hi Moses,\n\nThanks for thinking of us, and congratulations on the Ruaka branch.\n\nAt 40 kg a month you'd be on our second price tier: KES 2,150 per kg for Mlima Espresso, our house blend, delivered weekly at no charge within Nairobi. The minimum is 5 kg per delivery.\n\nBarista training is included: two sessions at each branch when you start, and a refresher whenever you take on new staff. We can lend grinders on 12-month agreements.\n\nWould you like to come for a cupping at the roastery on Ngong Road? Tuesday or Thursday morning works well for us.\n\nBest,\nAchieng",
      },
      { ago: 168, from: "achieng", kind: "note", text: "Sent tier 2 pricing. If they sign for 12 months, we could do tier 3 from the third month. @wanjiru ok with that?" },
      { ago: 151, from: "wanjiru", kind: "note", text: "Yes, as long as it's all three branches." },
      {
        ago: 31,
        from: "customer",
        text: "Hi Achieng,\n\nThursday at 10 works. I'll bring our head barista, Lucy.\n\nCould we also taste a couple of single origins? We're thinking about a rotating filter coffee at the Karen branch.\n\nThanks,\nMoses",
      },
    ],
  },
  {
    customer: "peter",
    inbox: "email",
    subject: "Bag arrived torn",
    status: "snoozed",
    snoozeHours: 7,
    priority: "medium",
    assignee: "faith",
    team: "billing",
    labels: ["refund"],
    sla: "standard",
    lines: [
      {
        ago: 1520,
        from: "customer",
        text: "Hello,\n\nMy order MC-20812 came this morning and one of the two 500 g bags of Nyeri Peaberry was split along the bottom, with coffee all over the box. The other bag is fine.\n\nCan you replace it, or refund that bag?\n\nPeter",
      },
      { ago: 1520, from: "auto", kind: "activity", by: "refunds", text: "Automation “Tag refund requests” added label refund" },
      {
        ago: 1460,
        from: "faith",
        text: "Hi Peter,\n\nI'm really sorry, that's not how it should have reached you. A replacement bag of Nyeri Peaberry is going out with tomorrow's Nairobi deliveries, and there's no need to send the torn one back.\n\nI've also passed this on to our packing team so they can check that batch.\n\nFaith",
      },
      { ago: 1460, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri self-assigned this conversation" },
      { ago: 1459, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri moved this to the Billing team" },
      { ago: 1392, from: "customer", text: "Thanks Faith, that's great service. Can it come after 4pm? I'm at work until then.\n\nPeter" },
      { ago: 1371, from: "faith", text: "Hi Peter,\n\nDone, it's on the afternoon run (4–7pm). The rider will call when he's close.\n\nFaith" },
      {
        ago: 1368,
        from: "faith",
        kind: "note",
        text: "Second split bag from the Ngong Road packing line this week. @wanjiru could it be the new valve bags? Snoozing until the delivery's done so we can check it arrived ok.",
      },
      { ago: 1367, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri snoozed this until {snooze}" },
      { ago: 1350, from: "wanjiru", kind: "note", text: "Thanks Faith. I'll raise it with packing in tomorrow's morning meeting." },
    ],
  },
  {
    customer: "sarah",
    inbox: "email",
    subject: "eTIMS invoice for order MC-20540",
    status: "pending",
    assignee: "faith",
    team: "billing",
    labels: ["billing"],
    sla: "standard",
    lines: [
      {
        ago: 2890,
        from: "customer",
        text: "Good morning,\n\nKindly share an eTIMS invoice for our last office order, MC-20540. Our KRA PIN is P051467289Q.\n\nRegards,\nSarah Mutua\nAccounts, Nyota Dental Clinic",
      },
      { ago: 2860, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau assigned this to Faith Njeri" },
      { ago: 2860, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau moved this to the Billing team" },
      {
        ago: 2850,
        from: "faith",
        text: "Hi Sarah,\n\nDone. The eTIMS invoice for MC-20540 (KES 18,600) is under Orders → Invoices in your account, with your PIN on it.\n\nWould you like future invoices emailed to this address automatically?\n\nFaith",
      },
      { ago: 2849, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri added label billing" },
      { ago: 2849, from: "faith", kind: "activity", by: "faith", text: "Faith Njeri marked this as pending (waiting on the customer)" },
    ],
  },
  {
    customer: "hassan",
    inbox: "email",
    subject: "Order to Nyali – tracking number?",
    status: "open",
    team: "orders",
    labels: ["delivery"],
    sla: "standard",
    unread: 1,
    lines: [
      {
        ago: 190,
        from: "customer",
        text: "Hi,\n\nI ordered last week for delivery to Nyali, Mombasa (MC-20864) and paid the KES 450 upcountry delivery. Nothing yet. Is there a tracking number I can follow up with?\n\nHassan",
      },
      { ago: 150, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau moved this to the Orders & delivery team" },
      { ago: 150, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau added label delivery" },
    ],
  },
  {
    customer: "lucy",
    inbox: "email",
    subject: "Thank you!",
    status: "resolved",
    assignee: "wanjiru",
    labels: ["feedback"],
    sla: "standard",
    csat: { rating: 5, comment: "" },
    lines: [
      {
        ago: 4320,
        from: "customer",
        text: "Hi Mlima team,\n\nJust wanted to say the Kirinyaga AA in this month's subscription is the best coffee I've made at home. My partner, who only drinks tea, asked for a second cup. That's a first.\n\nKeep doing what you're doing!\nLucy",
      },
      {
        ago: 4270,
        from: "wanjiru",
        text: "Hi Lucy,\n\nThis made our whole morning. I've shared it with the roasting team. Converting a tea drinker is the best review we could ask for!\n\nWanjiru",
      },
      { ago: 4270, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau self-assigned this conversation" },
      { ago: 4269, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau added label feedback" },
      { ago: 4268, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau resolved this conversation" },
      { ago: 4268, from: "auto", text: "{csat}" },
    ],
  },
  {
    customer: "joseph",
    inbox: "whatsapp",
    status: "open",
    assignee: "baraka",
    sla: "standard",
    unread: 2,
    lines: [
      { ago: 52, from: "customer", text: "Habari. Do you deliver to Thika?" },
      { ago: 52, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      { ago: 47, from: "baraka", text: "Habari Joseph! Yes, we deliver to Thika on Tuesdays and Fridays. Delivery is KES 350, and free on orders over KES 4,000." },
      { ago: 45, from: "customer", text: "Sawa. I want 1kg Mlima Espresso beans and 500g of the Nyeri peaberry ground for moka pot" },
      {
        ago: 41,
        from: "baraka",
        text: "Got it:\n• 1 kg Mlima Espresso, whole bean\n• 500 g Nyeri Peaberry, ground for moka pot\nThat's KES 5,450 with free delivery. Shall I send the M-Pesa prompt to this number?",
      },
      { ago: 9, from: "customer", text: "Yes send" },
      { ago: 8, from: "customer", text: "Also can it come on Friday? I travel tomorrow" },
    ],
  },
  {
    customer: "mercy",
    inbox: "whatsapp",
    status: "pending",
    assignee: "wanjiru",
    sla: "standard",
    lines: [
      { ago: 3010, from: "customer", text: "Hi, do you still have the gift box with the enamel mug? It's for my boss's birthday" },
      { ago: 3010, from: "auto", kind: "activity", text: "Assigned to Wanjiru Kamau automatically" },
      {
        ago: 3002,
        from: "wanjiru",
        text: "Hi Mercy! Yes we do. It has 500 g of Kirinyaga AA, an enamel mug and a handwritten card, KES 3,200. Want me to set one aside for you?",
      },
      { ago: 2995, from: "customer", text: "Let me confirm with my colleagues first, we're contributing. Will get back to you" },
      { ago: 2990, from: "wanjiru", text: "Sure, no rush. I'll hold one for you until the end of the week." },
      { ago: 2989, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau marked this as pending (waiting on the customer)" },
    ],
  },
  {
    customer: "omar",
    inbox: "whatsapp",
    status: "resolved",
    assignee: "kevin",
    sla: "standard",
    csat: { rating: 4, comment: "Quick reply even on a weekend" },
    lines: [
      { ago: 2400, from: "customer", text: "Salaam, is the shop open on Sunday? I want to pick up beans" },
      { ago: 2400, from: "auto", kind: "activity", by: "weekend", text: "Automation “WhatsApp after hours goes to Kevin” assigned this to Kevin Mwangi" },
      {
        ago: 2380,
        from: "kevin",
        text: "Wa alaikum salaam Omar! The shop at the roastery is open on Saturdays from 9 to 2, but closed on Sundays. Want to order now and pick up on Saturday?",
      },
      { ago: 2370, from: "customer", text: "Ok. 500g Mlima Espresso for Saturday pickup please" },
      { ago: 2365, from: "kevin", text: "Done ✅ It'll be at the front desk with your name on it. You can pay with M-Pesa or card when you pick it up." },
      { ago: 2360, from: "customer", text: "Shukran" },
      { ago: 2358, from: "kevin", kind: "activity", by: "kevin", text: "Kevin Mwangi resolved this conversation" },
      { ago: 2358, from: "auto", text: "{csat}" },
    ],
  },
  {
    customer: "shiko",
    inbox: "instagram",
    status: "open",
    sla: "standard",
    unread: 2,
    lines: [
      { ago: 88, from: "customer", text: "Hey! Saw your V60 reel 😍 what ratio do you use?" },
      { ago: 87, from: "customer", text: "and is that the Kirinyaga or the Nyeri one?" },
    ],
  },
  {
    customer: "tobias",
    inbox: "instagram",
    status: "pending",
    assignee: "wanjiru",
    labels: ["feedback"],
    sla: "standard",
    lines: [
      {
        ago: 5300,
        from: "customer",
        text: "Hi Mlima! I run a small coffee page here in Nairobi (about 12k followers). Would you be open to a collab? I'd love to feature the roastery",
      },
      {
        ago: 5170,
        from: "wanjiru",
        text: "Hi Tobias, thanks for reaching out! We'd love that. Could you email a couple of ideas to hello@mlimacoffee.example? I'll make sure it gets to the right person.",
      },
      { ago: 5170, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau self-assigned this conversation" },
      { ago: 5169, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau added label feedback" },
      { ago: 5168, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau marked this as pending (waiting on the customer)" },
    ],
  },
  {
    customer: "esther",
    inbox: "messenger",
    status: "resolved",
    assignee: "kevin",
    sla: "standard",
    lines: [
      { ago: 6000, from: "customer", text: "Are you open on public holidays?" },
      {
        ago: 5900,
        from: "kevin",
        text: "Hi Esther! The online shop is always open, but we don't roast or deliver on public holidays. Orders placed on a holiday go out the next working day.",
      },
      { ago: 5900, from: "kevin", kind: "activity", by: "kevin", text: "Kevin Mwangi self-assigned this conversation" },
      { ago: 5890, from: "customer", text: "Ok thanks" },
      { ago: 5885, from: "kevin", kind: "activity", by: "kevin", text: "Kevin Mwangi resolved this conversation" },
      { ago: 5885, from: "auto", text: "{csat}" },
    ],
  },
  {
    customer: "tom",
    inbox: "messenger",
    status: "open",
    priority: "urgent",
    assignee: "faith",
    team: "billing",
    labels: ["billing", "refund"],
    sla: "standard",
    unread: 1,
    replyStatus: "delivered",
    lines: [
      { ago: 38, from: "customer", text: "You've charged me twice for this month's subscription. KES 3,300 x2!! I need this sorted today" },
      { ago: 38, from: "auto", kind: "activity", by: "refunds", text: "Automation “Tag refund requests” added label refund" },
      { ago: 34, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau assigned this to Faith Njeri" },
      { ago: 34, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau set the priority to Urgent" },
      { ago: 34, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau moved this to the Billing team" },
      { ago: 33, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau added label billing" },
      {
        ago: 26,
        from: "faith",
        text: "Hi Tom, I'm sorry about this. I can see both charges: the first one timed out at your bank and our system tried again. I've just refunded the second KES 3,300. Card refunds take 5–7 working days to show, but you'll get a confirmation email from us today.",
      },
      { ago: 19, from: "customer", text: "Ok. Please make sure it doesn't happen again next month" },
    ],
  },
  {
    customer: "lilian",
    inbox: "web",
    status: "open",
    priority: "medium",
    assignee: "achieng",
    team: "wholesale",
    labels: ["wholesale"],
    sla: "wholesale",
    unread: 1,
    page: { url: `${SITE}/gifts`, title: "Corporate gifts · Mlima Coffee", browser: "Edge on Windows" },
    lines: [
      {
        ago: 230,
        from: "customer",
        text: "Hello, I'm organising gifts for our staff for the hotel's 10th anniversary, about 60 people. Do you do gift boxes with our logo on the card?",
      },
      { ago: 230, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      { ago: 211, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau moved this to the Wholesale team" },
      { ago: 211, from: "wanjiru", kind: "activity", by: "wanjiru", text: "Wanjiru Kamau assigned this to Achieng Odhiambo" },
      {
        ago: 195,
        from: "achieng",
        text: "Hi Lilian, congratulations on 10 years! Yes, we do. For 60 boxes we can print your logo on the card and the sleeve. Each box has 250 g of coffee and an enamel mug, and it works out at KES 2,400 per box. When do you need them?",
      },
      { ago: 180, from: "customer", text: "In 3 weeks. Can some people get a different coffee? A few don't take caffeine" },
      {
        ago: 170,
        from: "achieng",
        text: "Of course, we can mix in decaf. Send me the split (say 50 regular, 10 decaf) and your logo as a PNG or PDF, and I'll send a proof by tomorrow.",
      },
      { ago: 168, from: "achieng", kind: "note", text: "Corporate order: 60 boxes ≈ KES 144,000. @wanjiru can you confirm mug stock before we promise 3 weeks?" },
      { ago: 40, from: "customer", text: "Great. 52 regular and 8 decaf. I'll email the logo to you today" },
    ],
  },
  {
    customer: "ian",
    inbox: "web",
    status: "open",
    priority: "high",
    assignee: "baraka",
    labels: ["website"],
    sla: "standard",
    page: { url: `${SITE}/checkout`, title: "Checkout · Mlima Coffee", browser: "Firefox on Linux" },
    lines: [
      { ago: 75, from: "customer", text: "Checkout keeps failing at the payment step. Tried 3 times now. It just says 'Something went wrong'" },
      { ago: 75, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      { ago: 70, from: "baraka", text: "Sorry about that, Ian. Are you paying by card or M-Pesa?" },
      { ago: 68, from: "customer", text: "Card. Visa" },
      {
        ago: 64,
        from: "baraka",
        kind: "note",
        text: "Reproduced it: the card form doesn't load in Firefox with strict tracking protection. Chrome is fine. @wanjiru can you let the web developer know?",
      },
      { ago: 63, from: "baraka", kind: "activity", by: "baraka", text: "Baraka Otieno set the priority to High" },
      { ago: 63, from: "baraka", kind: "activity", by: "baraka", text: "Baraka Otieno added label website" },
      {
        ago: 60,
        from: "baraka",
        text: "Thanks! It looks like Firefox's strict tracking protection is blocking our card form. While we fix it, could you try another browser, or pay with M-Pesa? Your basket is saved.",
      },
      { ago: 55, from: "customer", text: "Worked in Chrome. Thanks! You should fix that though" },
      { ago: 54, from: "baraka", text: "We will, our developer is already on it. Thanks for flagging it, Ian!" },
    ],
  },
  {
    customer: "ruth",
    inbox: "email",
    subject: "New delivery address",
    status: "resolved",
    assignee: "kevin",
    labels: ["subscription"],
    sla: "standard",
    csat: { rating: 3, comment: "Took a while to get an answer, but sorted in the end." },
    lines: [
      {
        ago: 3600,
        from: "customer",
        text: "Hello,\n\nWe've moved. Please send my subscription deliveries to Apartment 4B, Muthithi Road, Westlands from now on.\n\nThanks,\nRuth",
      },
      {
        ago: 2950,
        from: "kevin",
        text: "Hi Ruth,\n\nSorry for the slow reply. Your new address is saved (Apartment 4B, Muthithi Road, Westlands) and your next delivery will go there.\n\nKevin",
      },
      { ago: 2950, from: "kevin", kind: "activity", by: "kevin", text: "Kevin Mwangi self-assigned this conversation" },
      { ago: 2949, from: "kevin", kind: "activity", by: "kevin", text: "Kevin Mwangi added label subscription" },
      { ago: 2948, from: "kevin", kind: "activity", by: "kevin", text: "Kevin Mwangi resolved this conversation" },
      { ago: 2948, from: "auto", text: "{csat}" },
    ],
  },
  {
    customer: "collins",
    inbox: "whatsapp",
    status: "snoozed",
    snoozeHours: 62,
    assignee: "baraka",
    sla: "standard",
    lines: [
      { ago: 600, from: "customer", text: "When is the Mt Elgon natural coming back?" },
      { ago: 600, from: "auto", kind: "activity", text: "Assigned to Baraka Otieno automatically" },
      { ago: 590, from: "baraka", text: "Hi Collins! The new lot lands next week. Want me to message you as soon as it's on the site?" },
      { ago: 585, from: "customer", text: "Yes please 🙏" },
      { ago: 584, from: "baraka", text: "Will do!" },
      { ago: 583, from: "baraka", kind: "activity", by: "baraka", text: "Baraka Otieno snoozed this until {snooze}" },
    ],
  },
  {
    customer: "linda",
    inbox: "messenger",
    status: "open",
    sla: "standard",
    unread: 1,
    lines: [{ ago: 14, from: "customer", text: "Hi do you have 250g bags of the espresso blend? The website only shows 1kg" }],
  },
]

/* ─────────────────────────── History (generated) ─────────────────────────── */

/** Who usually answers a kind of conversation. */
export type Owner = "orders" | "billing" | "wholesale" | "any"

export interface ThreadTemplate {
  weight: number
  inboxes: InboxKey[]
  labels: LabelKey[]
  owner: Owner
  subjects?: string[]
  /** Alternating customer/team turns; any variant of a turn fits any variant of its neighbours. */
  turns: string[][]
}

/**
 * Placeholders: {first} customer first name, {agent} teammate first name, {order} order number,
 * {area} Nairobi neighbourhood, {town} town outside Nairobi, {code} M-Pesa code, {amount} money,
 * {tracking} courier tracking number, {bean} a coffee.
 */
export const TEMPLATES: ThreadTemplate[] = [
  {
    weight: 9,
    inboxes: ["web", "whatsapp", "messenger"],
    labels: ["delivery"],
    owner: "orders",
    turns: [
      ["Hi, any update on {order}? It was supposed to come today", "Hello! Is my order coming today? {order}", "Hi, where's my coffee? 😅 Order {order}"],
      ["Hi {first}! It's out with the rider now and should reach {area} within the hour.", "Hi {first}, it left the roastery after lunch and it's on the {area} run. You should have it before 6."],
      ["Thanks 🙏", "Ok great, thank you", "Perfect. Asante!"],
    ],
  },
  {
    weight: 5,
    inboxes: ["email", "whatsapp", "web"],
    labels: ["delivery"],
    owner: "orders",
    subjects: ["Delivery to {town}", "Tracking number for {order}"],
    turns: [
      ["Hi, I ordered for delivery to {town} ({order}). Is there a tracking number?", "Good morning. When will my order get to {town}? It's {order}"],
      ["Hi {first}, it was handed to the courier this morning. Upcountry parcels take 1–2 working days, and your tracking number is {tracking}. The courier will call you when it reaches {town}."],
      ["Got it, thanks", "Thank you!", "Received it today, thanks for the help"],
    ],
  },
  {
    weight: 4,
    inboxes: ["web", "whatsapp", "email"],
    labels: ["delivery"],
    owner: "orders",
    subjects: ["Change delivery address"],
    turns: [
      ["Can I change the delivery address for {order}? I'll be at the office in {area} instead", "Hi, can the rider bring {order} to my office in {area}? I won't be home"],
      ["Sure, done. I've changed it to {area}, same delivery window.", "No problem! I've updated the address to {area}. The rider will call before he arrives."],
      ["Asante sana", "Thank you!"],
    ],
  },
  {
    weight: 4,
    inboxes: ["whatsapp", "web", "messenger"],
    labels: ["delivery"],
    owner: "orders",
    turns: [
      ["The rider called while I was in a meeting and now he's left 😩 can he come back?", "Missed the rider earlier, sorry! Can he try again?"],
      ["No problem {first}, I've put you on this afternoon's run. Is 3 to 5pm ok?", "Not a problem. He can come back between 3 and 5pm today, does that work?"],
      ["Yes that works", "Perfect, I'll be in"],
      ["Done 👍 He'll call 10 minutes before.", "Great, you're booked in. He'll call before he gets there."],
    ],
  },
  {
    weight: 3,
    inboxes: ["web", "instagram", "whatsapp"],
    labels: [],
    owner: "any",
    turns: [
      ["Which grind should I choose for a moka pot?", "Hi, what grind do I order for a moka pot?"],
      [
        "Go for fine, about like table salt, a bit coarser than espresso. Fill the basket level and don't press it down.",
        "Fine, but not quite espresso-fine (think table salt). Fill the basket to the top without tamping, and take it off the heat as soon as it starts to gurgle.",
      ],
      ["Thanks!", "Perfect, will try that", "Great, thank you 🙏"],
    ],
  },
  {
    weight: 3,
    inboxes: ["web", "instagram"],
    labels: [],
    owner: "any",
    turns: [
      ["What grind is best for a V60?", "I just got a V60. Which grind and how much coffee?"],
      ["Medium-fine, like sand. Start with 15 g of coffee to 250 ml of water and aim for about 3 minutes in total. There's a step-by-step guide in our help center too."],
      ["Amazing, thanks", "Thank you!"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "instagram", "messenger"],
    labels: [],
    owner: "any",
    turns: [
      ["I have an Aeropress, which grind should I order?", "Hi! What grind works for an Aeropress?"],
      [
        "Medium-fine works well. Try 15 g of coffee with 230 ml of water at about 90°C, stir, wait 2 minutes and press.",
        "Medium-fine. Our favourite recipe: 15 g of coffee, 230 ml of water just below boiling, 2 minutes, then a slow press.",
      ],
      ["Thanks!", "Great, ordering now"],
    ],
  },
  {
    weight: 3,
    inboxes: ["web", "email", "whatsapp"],
    labels: [],
    owner: "any",
    subjects: ["Espresso tastes sour"],
    turns: [
      ["My espresso with the Kirinyaga tastes really sour. Am I doing something wrong?", "Hi, my shots with the Kirinyaga AA are coming out sour. Any tips?"],
      [
        "Kirinyaga is a bright, fruity coffee, so some acidity is normal, but sour usually means it's under-extracted. Try grinding a step finer and aim for about 36 g out from 18 g in, in 28 to 30 seconds. If you'd like something more chocolatey for espresso, Mlima Espresso is much easier to dial in.",
      ],
      ["Finer helped a lot. Thank you!", "Ok, will try that tomorrow morning. Thanks"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "instagram", "messenger"],
    labels: [],
    owner: "any",
    turns: [
      ["Should I keep the beans in the fridge?", "Is it ok to freeze coffee beans?"],
      [
        "We'd skip the fridge and the freezer unless you're storing it for months. They add moisture and pick up smells. Keep the bag sealed with the air squeezed out, somewhere cool and dark, and use it within 4 to 6 weeks of the roast date.",
      ],
      ["Ah ok, good to know", "Thanks for the tip!"],
    ],
  },
  {
    weight: 4,
    inboxes: ["web", "email", "whatsapp"],
    labels: ["subscription"],
    owner: "billing",
    subjects: ["Pausing my subscription"],
    turns: [
      ["I'm travelling for 3 weeks, can I pause my subscription?", "Hi! I'll be away for most of next month. Can you pause my coffee?"],
      [
        "Of course! It's paused, and it'll start again on its own after that. You can also do this yourself any time under Account → Subscription.",
        "Done, it's paused. Nothing will be charged while you're away, and we'll send a reminder a few days before it restarts.",
      ],
      ["Thanks!", "Perfect, thank you"],
    ],
  },
  {
    weight: 3,
    inboxes: ["web", "whatsapp"],
    labels: ["subscription"],
    owner: "billing",
    turns: [
      ["Can you skip my next delivery? I still have a full bag", "Hi, please skip this month's delivery, still have plenty"],
      ["Done, next month's delivery is skipped and you won't be charged for it.", "Sure! Skipped. Your next charge will be the month after."],
      ["Great, thanks", "Asante"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "email"],
    labels: ["subscription"],
    owner: "billing",
    subjects: ["Switching coffees"],
    turns: [
      ["Can I switch my subscription from Mlima Espresso to the Nyeri Peaberry?", "Hi, I'd like to change my subscription to the Nyeri Peaberry please"],
      [
        "Yes! I've switched it from your next delivery. The Peaberry is KES 4,300 per kg, so your monthly charge goes from KES 3,300 to KES 4,300. Let me know if you'd rather do 500 g.",
      ],
      ["That's fine, keep it at 1 kg. Thanks!"],
    ],
  },
  {
    weight: 2,
    inboxes: ["email", "web"],
    labels: ["subscription"],
    owner: "billing",
    subjects: ["Cancel subscription"],
    turns: [
      ["Hi, I'd like to cancel my subscription please", "Please cancel my monthly coffee, thank you"],
      ["Sorry to see you go, {first}. It's cancelled, so there won't be any more charges. If you don't mind me asking, why are you leaving? It really helps us."],
      ["Just cutting back on costs for now. The coffee is great though", "Moving abroad! Will miss it"],
      ["Totally understand. Your account stays open if you ever want to come back. Thanks for being with us."],
    ],
  },
  {
    weight: 4,
    inboxes: ["web", "whatsapp"],
    labels: ["billing"],
    owner: "billing",
    turns: [
      ["I didn't get the M-Pesa prompt at checkout", "The M-Pesa prompt isn't coming to my phone"],
      ["Sorry about that! The prompt sometimes times out if the phone is locked. I've sent a fresh one to your number, and it's valid for about a minute."],
      ["Got it now, paid", "Done ✅"],
      ["Received, thanks {first}! Your order is confirmed."],
    ],
  },
  {
    weight: 4,
    inboxes: ["web", "email", "whatsapp"],
    labels: ["billing"],
    owner: "billing",
    subjects: ["Payment not showing"],
    turns: [
      ["I paid but the order still shows unpaid. Code {code}", "Hi, I've paid for {order} with M-Pesa ({code}) but the site says pending"],
      ["Thanks {first}, I found the payment and matched it to {order}. You'll get a confirmation email in a minute."],
      ["Great, thanks", "Got the email, thank you"],
    ],
  },
  {
    weight: 2,
    inboxes: ["email", "web"],
    labels: ["billing"],
    owner: "billing",
    subjects: ["Receipt with company name", "Receipt for {order}"],
    turns: [
      ["Can I get a receipt with my company name for {order}? It's for expenses", "Hello, please add our company name to the receipt for {order}"],
      ["Sure! I've added it and sent the receipt to your email again. You can also download it any time from Orders → Receipts."],
      ["Got it, thanks", "Received, thank you"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "whatsapp", "email"],
    labels: ["refund"],
    owner: "orders",
    subjects: ["Wrong grind in my order"],
    turns: [
      ["I ordered whole beans but got ground coffee 😕 ({order})", "Hi, my order {order} came ground but I asked for whole beans"],
      ["So sorry, {first}, that's our mistake. A bag of whole beans is going out on today's run, and please keep the ground one. No need to send it back."],
      ["Wow, thank you, that's generous", "Thanks for sorting it so fast"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "email", "messenger"],
    labels: ["refund", "billing"],
    owner: "billing",
    subjects: ["Refund for cancelled order"],
    turns: [
      ["I cancelled {order} but haven't got my money back", "Hi, still waiting for the refund for {order}"],
      ["Hi {first}, the refund of {amount} went out yesterday. M-Pesa refunds usually arrive within 24 hours, so could you check for a message from MLIMA COFFEE?"],
      ["Yes it's there, sorry I missed it", "Found it, thanks!"],
      ["No worries at all!"],
    ],
  },
  {
    weight: 2,
    inboxes: ["email", "web"],
    labels: ["wholesale"],
    owner: "wholesale",
    subjects: ["Office coffee supply", "Coffee for our office"],
    turns: [
      ["Hi, we're an office of about 25 people in {area}. Do you supply offices?", "Hello, do you do regular coffee deliveries for offices? We're about 30 people in {area}"],
      ["Hi {first}, yes we do! Most offices your size use 4 to 5 kg a month. We deliver weekly and can lend you a grinder. I'll email over our office price list now."],
      ["Thanks, got it. We'll start with 4 kg a month", "Received, thank you. I'll share it with our office manager"],
    ],
  },
  {
    weight: 2,
    inboxes: ["email"],
    labels: ["wholesale"],
    owner: "wholesale",
    subjects: ["Wholesale enquiry", "Supplying our new café"],
    turns: [
      [
        "Hi, do you supply cafés? We're opening in {town} next month and looking for a roaster.",
        "Hello, we run a small café in {town} and we're looking for a new coffee supplier. Do you do wholesale?",
      ],
      [
        "Congratulations on the café! We do. Wholesale starts at 5 kg per delivery, and new accounts get two barista training sessions. I've sent our price list to your email. Would you like to come for a cupping at the roastery?",
      ],
      ["Yes please, we'll come by next week", "Thank you, we'll look through it and get back to you"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "instagram", "messenger"],
    labels: [],
    owner: "any",
    turns: [
      ["How fresh are the beans? When are they roasted?", "Do you print roast dates on the bags?"],
      ["We roast Monday to Thursday and ship within 3 days of roasting. The roast date is printed on every bag."],
      ["Nice, thanks", "Great 👍"],
    ],
  },
  {
    weight: 3,
    inboxes: ["web", "whatsapp", "instagram"],
    labels: [],
    owner: "any",
    turns: [
      ["Is the {bean} back in stock?", "Hi! Any {bean} left?"],
      ["It is! A new lot came in this week, and both 250 g and 500 g bags are on the site.", "Yes, we just roasted a fresh batch. Grab it while it lasts!"],
      ["Ordering now 😊", "Yay, thanks!"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "messenger", "instagram"],
    labels: [],
    owner: "any",
    turns: [
      ["Do you have decaf?", "Hi, any decaf options?"],
      ["We do: a Swiss Water decaf from Colombia, the only coffee we don't source in Kenya. It's smooth and chocolatey, KES 1,250 for 250 g."],
      ["Perfect, thanks", "Ok great, I'll get one"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "whatsapp", "instagram"],
    labels: [],
    owner: "any",
    turns: [
      ["Do you do gift wrapping? I want to send coffee to my mum in {town}", "Can I send a bag of coffee as a gift to someone in {town}?"],
      ["We do! Add a gift note at checkout and we'll wrap it in kraft paper with a handwritten card. Delivery to {town} is KES 450."],
      ["Lovely, thank you", "Perfect, thanks!"],
    ],
  },
  {
    weight: 2,
    inboxes: ["email", "instagram", "web", "whatsapp"],
    labels: ["feedback"],
    owner: "any",
    subjects: ["Just a thank you"],
    turns: [
      [
        "Just wanted to say the Kirinyaga AA is the best coffee I've had in years. That's all 😄",
        "Your rider today was so polite and careful with the box. Please thank him!",
        "The new Mt Elgon natural is incredible. Please never stop roasting it",
      ],
      ["This made our day, thank you {first}! I'll pass it on to the team."],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "email"],
    labels: ["website"],
    owner: "any",
    subjects: ["Can't log in"],
    turns: [
      ["I can't log in to my account, the reset email isn't arriving", "Hi, the password reset email never comes"],
      ["Hi {first}, I've sent it again. It sometimes lands in Promotions or Spam, and it comes from no-reply@mlimacoffee.example."],
      ["Found it in spam. Thanks!", "Got it now, thank you"],
    ],
  },
  {
    weight: 2,
    inboxes: ["web", "messenger"],
    labels: ["website"],
    owner: "any",
    turns: [
      ["The code WELCOME10 isn't working at checkout", "Hi, my discount code isn't working"],
      ["Sorry about that! WELCOME10 only works on a first order, but I've taken 10% off your basket anyway. Refresh the checkout page and you'll see it."],
      ["Works now, thanks", "Thank you!"],
    ],
  },
  {
    weight: 1,
    inboxes: ["messenger", "web", "whatsapp"],
    labels: [],
    owner: "any",
    turns: [
      ["Are you open on public holidays?", "Do you deliver on public holidays?"],
      ["The online shop is always open, but we don't roast or deliver on public holidays. Orders placed on a holiday go out the next working day."],
      ["Ok thanks", "Noted, thanks"],
    ],
  },
]

export const CSAT_COMMENTS: Record<number, string[]> = {
  5: ["Quick and friendly, thank you!", "Sorted in minutes 👌", "{agent} was super helpful", "Great service as always", "Very helpful, thanks", "", "", ""],
  4: ["Helpful, thanks", "Good, but the delivery was still late", "Took a little while but sorted", "", ""],
  3: ["Okay. Took a while to get an answer", "Fine, but I had to follow up twice", ""],
  2: ["Still waiting for my refund to show", "Slow reply"],
  1: ["Nobody answered until the next day", "Not happy with how this was handled"],
}

/* ─────────────────────────── Generated customers ─────────────────────────── */

export const FIRST_NAMES = [
  "Wanjiku", "Akinyi", "Njeri", "Chebet", "Wambui", "Nyambura", "Atieno", "Mumbua", "Nekesa", "Zawadi", "Halima", "Fatuma", "Wairimu",
  "Kemunto", "Jepkoech", "Auma", "Nduta", "Muthoni", "Grace", "Joy", "Caroline", "Diana", "Priya", "Aisha", "Sharon", "Brenda", "Purity",
  "Naliaka", "Moraa", "Wangari", "Mwende", "Kanini", "Beatrice", "Irene", "Cynthia", "Vivian", "Ann", "Kiprop", "Kibet", "Juma", "Abdi",
  "Dennis", "Victor", "Felix", "Samuel", "David", "Eric", "George", "Ravi", "Stephen", "Mark", "Allan", "Martin", "Edwin", "Patrick",
  "Nelson", "Hussein", "Yusuf", "James", "Ken", "Alex", "Fredrick", "Kelvin", "Austin", "Wycliffe", "Philip", "Elijah",
]

export const LAST_NAMES = [
  "Kamau", "Otieno", "Mwangi", "Njoroge", "Ochieng", "Kiprotich", "Chebet", "Mutua", "Wekesa", "Barasa", "Omondi", "Nyaga", "Kariuki",
  "Muriuki", "Gitau", "Ngugi", "Karanja", "Maina", "Kimani", "Odhiambo", "Owino", "Okoth", "Kiptoo", "Rotich", "Langat", "Koech",
  "Mohamed", "Abdullahi", "Hussein", "Shah", "Patel", "Mbugua", "Wafula", "Simiyu", "Onyango", "Kilonzo", "Musyoka", "Ndungu", "Wambua",
  "Njenga", "Gachanja", "Mutiso", "Cheruiyot", "Wanyama", "Oduor", "Nyamweya", "Achieng", "Kiprono", "Mwaura", "Kinyua",
]

export const AREAS = [
  "Kilimani", "Westlands", "Karen", "South B", "South C", "Kileleshwa", "Lavington", "Parklands", "Upper Hill", "Ngong Road", "Langata",
  "Runda", "Gigiri", "Hurlingham", "Embakasi", "Donholm", "Kasarani", "Ruaka", "Syokimau", "Rongai",
]

export const TOWNS = ["Nakuru", "Mombasa", "Kisumu", "Eldoret", "Nyeri", "Nanyuki", "Machakos", "Naivasha", "Kericho", "Meru", "Kitale", "Malindi", "Kakamega", "Embu"]

export const BEANS = ["Mt Elgon Natural", "Nyeri Peaberry", "Kirinyaga AA", "Kiambu Blend"]

export const AMOUNTS = ["KES 1,250", "KES 1,750", "KES 2,050", "KES 2,350", "KES 3,300", "KES 4,250"]

export const COMPANIES = ["Savanna Co-working", "Tamu Bakery", "Kijani Architects", "Upper Hill Physio", "Mawingu Studios", "Jacaranda Law"]
