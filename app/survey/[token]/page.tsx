import type { Metadata } from "next"
import { eq } from "drizzle-orm"

import { SurveyForm } from "@/components/survey/survey-form"
import { workspaceSettings } from "@/lib/server/auth/session"
import { db, schema } from "@/lib/server/db"
import { conversationFromSurveyToken, SURVEY_DAYS } from "@/lib/server/services/csat"
import { widgetConfig } from "@/lib/server/services/widget"

export const metadata: Metadata = { title: "How did we do?", robots: { index: false, follow: false } }

async function load(conversationId: string) {
  const [row] = await db
    .select({ conversation: schema.conversations, workspace: schema.workspaces, inbox: schema.inboxes, assignee: schema.users.name })
    .from(schema.conversations)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.conversations.workspaceId))
    .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.conversations.inboxId))
    .leftJoin(schema.users, eq(schema.users.id, schema.conversations.assigneeId))
    .where(eq(schema.conversations.id, conversationId))
    .limit(1)
  if (!row) return null
  const [answer] = await db.select().from(schema.csatResponses).where(eq(schema.csatResponses.conversationId, conversationId)).limit(1)
  const expired = Boolean(row.conversation.csatSentAt && Date.now() - row.conversation.csatSentAt.getTime() > SURVEY_DAYS * 86_400_000)
  return { ...row, answer: answer ?? null, expired }
}

function Shell({ workspace, accent, children }: { workspace?: string; accent: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center bg-[#f6f7f9] px-4 py-10 text-gray-900 sm:justify-center sm:py-16">
      <main className="w-full max-w-[460px]">
        {workspace ? (
          <div className="mb-6 flex items-center justify-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg text-[15px] font-bold text-white" style={{ background: accent }}>
              {workspace.trim().charAt(0).toUpperCase()}
            </span>
            <span className="text-[17px] font-semibold">{workspace}</span>
          </div>
        ) : null}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-8">{children}</div>
        <p className="mt-6 text-center text-[12px] text-gray-400">Powered by RelayDesk</p>
      </main>
    </div>
  )
}

export default async function SurveyPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ rating?: string }> }) {
  const { token } = await params
  const { rating } = await searchParams
  const conversationId = conversationFromSurveyToken(token)
  const row = conversationId && /^[0-9a-f-]{36}$/i.test(conversationId) ? await load(conversationId) : null

  if (!row?.conversation.csatSentAt) {
    return (
      <Shell accent="#f2a428">
        <h1 className="text-[19px] font-semibold">This survey link doesn&apos;t work</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-gray-600">Part of the link may be missing. Try opening it again from the message we sent you.</p>
      </Shell>
    )
  }

  const settings = workspaceSettings(row.workspace.settings)
  const accent = row.inbox.channel === "widget" ? widgetConfig(row.inbox).color : settings.helpCenter.accentColor
  if (row.expired) {
    return (
      <Shell workspace={row.workspace.name} accent={accent}>
        <h1 className="text-[19px] font-semibold">This survey has closed</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
          Surveys stay open for {SURVEY_DAYS} days. If there&apos;s anything you&apos;d still like to tell us, just reply to the conversation.
        </p>
      </Shell>
    )
  }

  const preset = Number(rating)
  return (
    <Shell workspace={row.workspace.name} accent={accent}>
      <SurveyForm
        token={token}
        question={settings.csat.question}
        context={`About conversation #${row.conversation.number}${row.assignee ? ` with ${row.assignee.split(" ")[0]}` : ""}`}
        workspace={row.workspace.name}
        accent={accent}
        initialRating={row.answer?.rating ?? (Number.isInteger(preset) && preset >= 1 && preset <= 5 ? preset : null)}
        initialComment={row.answer?.comment ?? ""}
        answered={Boolean(row.answer)}
      />
    </Shell>
  )
}
