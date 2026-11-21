"use client"

import { useState, useTransition } from "react"
import { IconLoader2 } from "@tabler/icons-react"

import { submitSurvey } from "@/app/survey/[token]/actions"
import { RATINGS } from "@/lib/shared/csat"
import { cn } from "@/lib/utils"

/** Dark or white text, whichever reads better on the accent colour. */
function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.55 ? "#1f1300" : "#ffffff"
}

export function SurveyForm(props: {
  token: string
  question: string
  context: string
  workspace: string
  accent: string
  initialRating: number | null
  initialComment: string
  answered: boolean
}) {
  const [rating, setRating] = useState<number | null>(props.initialRating)
  const [comment, setComment] = useState(props.initialComment)
  const [done, setDone] = useState(props.answered)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (done) {
    const choice = RATINGS.find((item) => item.value === rating)
    return (
      <div className="text-center">
        <div className="text-[44px] leading-none">{choice?.emoji}</div>
        <h1 className="mt-4 text-[19px] font-semibold">Thanks for your feedback</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
          You rated the conversation “{choice?.label}”. It goes straight to the team at {props.workspace}.
        </p>
        <button type="button" onClick={() => setDone(false)} className="mt-5 text-[13px] font-medium text-gray-500 underline underline-offset-4 hover:text-gray-800">
          Change my answer
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!rating) {
          setError("Pick one of the faces first.")
          return
        }
        setError(null)
        startTransition(async () => {
          const result = await submitSurvey(props.token, rating, comment)
          if (result.ok) setDone(true)
          else setError(result.error)
        })
      }}
    >
      <p className="text-[13px] text-gray-500">{props.context}</p>
      <h1 className="mt-1 text-[19px] leading-snug font-semibold">{props.question}</h1>
      <div className="mt-6 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Your rating">
        {RATINGS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={rating === item.value}
            onClick={() => setRating(item.value)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-3 transition-all outline-none focus-visible:ring-3 focus-visible:ring-gray-300",
              rating === item.value ? "border-gray-300 bg-gray-50" : "border-transparent hover:bg-gray-50",
              rating !== null && rating !== item.value && "opacity-50 grayscale-[60%]"
            )}
          >
            <span className="text-[34px] leading-none">{item.emoji}</span>
            <span className="text-[12px] font-medium text-gray-600">{item.label}</span>
          </button>
        ))}
      </div>
      <label htmlFor="survey-comment" className="mt-6 block text-[13px] font-medium text-gray-800">
        Anything you&apos;d like to add? <span className="font-normal text-gray-400">(optional)</span>
      </label>
      <textarea
        id="survey-comment"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        rows={3}
        maxLength={2000}
        placeholder={rating && rating <= 3 ? "What could we have done better?" : "What went well?"}
        className="mt-2 w-full resize-none rounded-xl border border-gray-200 px-3.5 py-2.5 text-[14px] outline-none placeholder:text-gray-400 focus:border-gray-400 pointer-coarse:text-[16px]"
      />
      {error ? <p className="mt-2 text-[13px] text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[14px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
        style={{ background: props.accent, color: textOn(props.accent) }}
      >
        {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
        Send feedback
      </button>
    </form>
  )
}
