import type { Metadata } from "next"
import Link from "next/link"
import { IconExternalLink, IconPlus } from "@tabler/icons-react"

import { DeskPage } from "@/components/desk/desk-shell"
import { HelpCenterAdmin } from "@/components/desk/help-center/help-center-admin"
import { primaryButton } from "@/components/desk/settings/ui"
import { requireAdmin } from "@/lib/server/auth/dal"
import { appUrl } from "@/lib/server/env"
import { listArticles, listCategories } from "@/lib/server/services/help-center"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Help center" }

export default async function HelpCenterPage() {
  const session = await requireAdmin()
  const [articles, categories] = await Promise.all([listArticles(session.workspace.id), listCategories(session.workspace.id)])
  const publicUrl = `${appUrl()}/help/${session.workspace.slug}`
  const settings = session.workspace.settings.helpCenter
  return (
    <DeskPage
      title="Help center"
      description="Answers customers can find on their own, any time of day."
      actions={
        <>
          <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-medium text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink">
            View help center <IconExternalLink className="size-4" />
          </a>
          <Link href="/help-center/articles/new" className={cn("inline-flex h-10 items-center gap-1.5 rounded-[10px] px-4 text-[13.5px] font-semibold", primaryButton)}>
            <IconPlus className="size-4" /> New article
          </Link>
        </>
      }
    >
      <HelpCenterAdmin
        articles={articles}
        categories={categories}
        settings={{ enabled: settings.enabled, title: settings.title, intro: settings.intro, accentColor: settings.accentColor }}
        publicUrl={publicUrl}
      />
    </DeskPage>
  )
}
