import type { Metadata } from "next"

import { ArticleEditor } from "@/components/desk/help-center/article-editor"
import { requireAdmin } from "@/lib/server/auth/dal"
import { appUrl } from "@/lib/server/env"
import { listCategories } from "@/lib/server/services/help-center"

export const metadata: Metadata = { title: "New article" }

export default async function NewArticlePage() {
  const session = await requireAdmin()
  const categories = await listCategories(session.workspace.id)
  return <ArticleEditor article={null} categories={categories.map(({ id, name }) => ({ id, name }))} articlesUrl={`${appUrl()}/help/${session.workspace.slug}/articles`} />
}
