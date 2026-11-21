"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useId, useState, type ReactElement } from "react"
import { IconLoader2 } from "@tabler/icons-react"

import { api, ApiError, errorMessage } from "@/lib/client/api"
import { useDesk } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"
import { ChannelIcon } from "@/components/desk/parts"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

interface Template {
  name: string
  language: string
  category: string
  status: string
  body: string
  params: number
}

const fieldLabel = "text-[12.5px] font-medium text-desk-ink-2"
const selectClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"

export function NewConversationDialog({
  trigger,
  prefill,
}: {
  trigger: ReactElement
  /** Starting a conversation from a customer's profile. */
  prefill?: { name?: string; email?: string | null; phone?: string | null }
}) {
  const desk = useDesk()
  const router = useRouter()
  const toast = useToast()
  const formId = useId()
  const outbound = desk.inboxes.filter((inbox) => inbox.enabled && (inbox.channel === "email" || inbox.channel === "whatsapp"))
  const [open, setOpen] = useState(false)
  const [inboxId, setInboxId] = useState<string>("")
  const inbox = outbound.find((item) => item.id === inboxId) ?? outbound[0]
  const [to, setTo] = useState("")
  const [name, setName] = useState(prefill?.name ?? "")
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [templateKey, setTemplateKey] = useState("")
  const [params, setParams] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const templates = useQuery({
    queryKey: ["templates", inbox?.id],
    queryFn: () => api.get<Template[]>(`/api/app/inboxes/${inbox!.id}/templates`),
    enabled: open && inbox?.channel === "whatsapp",
    staleTime: 5 * 60_000,
  })
  const template = templates.data?.find((item) => `${item.name}:${item.language}` === templateKey)
  const preview = template ? template.body.replace(/\{\{(\d+)\}\}/g, (match, index: string) => params[Number(index) - 1] || match) : ""

  function reset(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) {
      const first = outbound[0]
      setTo(first?.channel === "whatsapp" ? (prefill?.phone ?? "") : (prefill?.email ?? ""))
      setName(prefill?.name ?? "")
      setSubject("")
      setBody("")
      setTemplateKey("")
      setParams([])
      setErrors({})
      setProblem(null)
    }
  }

  async function submit() {
    if (!inbox) return
    setSending(true)
    setErrors({})
    setProblem(null)
    try {
      if (inbox.channel === "whatsapp" && !template) throw new ApiError("Choose a template.", 400, { template: "Choose a template." })
      if (template && params.slice(0, template.params).some((value) => !value.trim())) {
        throw new ApiError("Fill in every placeholder.", 400, { params: "Fill in every placeholder." })
      }
      const started = await api.post<{ id: string; number: number }>("/api/app/conversations", {
        inboxId: inbox.id,
        to,
        name: name || undefined,
        subject,
        body,
        template: template
          ? { name: template.name, language: template.language, params: params.slice(0, template.params), preview }
          : undefined,
      })
      setOpen(false)
      toast(`Conversation #${started.number} started`)
      router.push(`/inbox?view=mine&c=${started.number}`)
    } catch (error) {
      if (error instanceof ApiError && error.fields) setErrors(error.fields)
      setProblem(errorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger render={trigger} />
      <DialogContent className="gap-5 p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">New conversation</DialogTitle>
          <DialogDescription>
            {outbound.length
              ? "Write to a customer first. Replies come back to this conversation, and it's assigned to you."
              : "You can start conversations by email or WhatsApp. Customers start website chats, Messenger and Instagram themselves."}
          </DialogDescription>
        </DialogHeader>

        {!outbound.length ? (
          <div className="rounded-lg border border-dashed border-desk-line p-4 text-[13px] text-desk-ink-2">
            {desk.isAdmin ? (
              <>
                Connect an email address or a WhatsApp number first.{" "}
                <Link href="/settings/inboxes/new" onClick={() => setOpen(false)} className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                  Add an inbox
                </Link>
              </>
            ) : (
              "Ask an admin to connect an email address or a WhatsApp number."
            )}
          </div>
        ) : (
          <form
            id={formId}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <label className="grid gap-1.5">
              <span className={fieldLabel}>From</span>
              <span className="relative">
                <select
                  value={inbox?.id}
                  onChange={(event) => {
                    setInboxId(event.target.value)
                    setTemplateKey("")
                    setParams([])
                    setErrors({})
                  }}
                  className={cn(selectClass, "pl-8")}
                >
                  {outbound.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {inbox ? <ChannelIcon channel={inbox.channel} colored className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" /> : null}
              </span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5">
                <span className={fieldLabel}>{inbox?.channel === "whatsapp" ? "Phone number" : "To"}</span>
                <Input
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  type={inbox?.channel === "whatsapp" ? "tel" : "email"}
                  required
                  autoComplete="off"
                  placeholder={inbox?.channel === "whatsapp" ? "+254 712 345 678" : "customer@example.com"}
                  aria-invalid={Boolean(errors.to)}
                />
                {errors.to ? <span className="text-xs text-destructive">{errors.to}</span> : null}
              </label>
              <label className="grid gap-1.5">
                <span className={fieldLabel}>
                  Name <span className="font-normal text-desk-ink-3">(optional)</span>
                </span>
                <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" placeholder="Wanjiru Kamau" />
              </label>
            </div>

            {inbox?.channel === "email" ? (
              <>
                <label className="grid gap-1.5">
                  <span className={fieldLabel}>Subject</span>
                  <Input value={subject} onChange={(event) => setSubject(event.target.value)} required autoComplete="off" placeholder="About your order" aria-invalid={Boolean(errors.subject)} />
                  {errors.subject ? <span className="text-xs text-destructive">{errors.subject}</span> : null}
                </label>
                <label className="grid gap-1.5">
                  <span className={fieldLabel}>Message</span>
                  <Textarea value={body} onChange={(event) => setBody(event.target.value)} rows={6} placeholder="Hi Wanjiru," aria-invalid={Boolean(errors.body)} />
                  {errors.body ? <span className="text-xs text-destructive">{errors.body}</span> : null}
                </label>
              </>
            ) : (
              <div className="grid gap-3">
                <label className="grid gap-1.5">
                  <span className={fieldLabel}>Template</span>
                  {templates.isLoading ? (
                    <span className="flex h-9 items-center gap-2 text-[13px] text-desk-ink-3">
                      <IconLoader2 className="size-4 animate-spin" /> Loading approved templates…
                    </span>
                  ) : templates.isError ? (
                    <span className="text-[13px] text-destructive">{errorMessage(templates.error)}</span>
                  ) : (
                    <select
                      value={templateKey}
                      onChange={(event) => {
                        setTemplateKey(event.target.value)
                        setParams([])
                      }}
                      className={selectClass}
                      aria-invalid={Boolean(errors.template)}
                    >
                      <option value="">Choose an approved template…</option>
                      {templates.data
                        ?.filter((item) => item.status === "APPROVED")
                        .map((item) => (
                          <option key={`${item.name}:${item.language}`} value={`${item.name}:${item.language}`}>
                            {item.name} ({item.language})
                          </option>
                        ))}
                    </select>
                  )}
                </label>
                {template && template.params > 0 ? (
                  <div className="grid gap-2">
                    {Array.from({ length: template.params }, (_, index) => (
                      <label key={index} className="grid gap-1">
                        <span className={fieldLabel}>{`Placeholder {{${index + 1}}}`}</span>
                        <Input
                          value={params[index] ?? ""}
                          onChange={(event) =>
                            setParams((list) => {
                              const next = list.slice()
                              next[index] = event.target.value
                              return next
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                ) : null}
                {template ? (
                  <div className="rounded-lg bg-[#e7f8ee] px-3 py-2.5 text-[13px] whitespace-pre-wrap text-[#0f3d26] dark:bg-emerald-400/10 dark:text-emerald-100">{preview}</div>
                ) : null}
              </div>
            )}
            {problem ? <p className="text-[13px] text-destructive">{problem}</p> : null}
          </form>
        )}

        <DialogFooter className="-mx-5 -mb-5 p-4">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          {outbound.length ? (
            <Button type="submit" form={formId} disabled={sending} className="bg-brand-400 text-brand-950 hover:bg-brand-300">
              {sending ? <IconLoader2 className="size-4 animate-spin" /> : null}
              Send
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
