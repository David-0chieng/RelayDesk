"use server"

import { headers } from "next/headers"

import { clientIp, rateLimit } from "@/lib/server/rate-limit"
import { conversationFromSurveyToken, submitCsat } from "@/lib/server/services/csat"

export type SurveyResult = { ok: true } | { ok: false; error: string }

export async function submitSurvey(token: string, rating: number, comment: string): Promise<SurveyResult> {
  const conversationId = conversationFromSurveyToken(token)
  if (!conversationId) return { ok: false, error: "This survey link isn't valid." }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Pick one of the faces first." }
  const limit = await rateLimit(`survey:${clientIp(await headers())}`, 30, 3600)
  if (!limit.allowed) return { ok: false, error: "That's a lot of attempts. Please try again in a little while." }
  const saved = await submitCsat(conversationId, rating, typeof comment === "string" ? comment.trim().slice(0, 2000) : "")
  return saved ? { ok: true } : { ok: false, error: "This survey has closed, so we couldn't save your answer." }
}
