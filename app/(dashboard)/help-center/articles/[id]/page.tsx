import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ArticleEditor } from "@/components/desk/help-center/article-editor"
import { HttpError } from "@/lib/server/api"
import { requireAdmin } from "@/lib/server/auth/dal"
import { appUrl } from "@/lib/server/env"
import { getArticle, listCategories } from "@/lib/server/services/help-center"

export const metadata: Metadata = { title: "Edit article" }

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin()
  const { id } = await params
  const article = await getArticle(session.workspace.id, id).catch((error) => {
    if (error instanceof HttpError && error.status === 404) notFound()
    throw error
  })
  const categories = await listCategories(session.workspace.id)
  return (
    <ArticleEditor
      key={article.id}
      article={{
        id: article.id,
        title: article.title,
        slug: article.slug,
        categoryId: article.categoryId,
        excerpt: article.excerpt,
        body: article.body,
        status: article.status,
        views: article.views,
        helpfulYes: article.helpfulYes,
        helpfulNo: article.helpfulNo,
        updatedAt: article.updatedAt.toISOString(),
      }}
      categories={categories.map(({ id: categoryId, name }) => ({ id: categoryId, name }))}
      articlesUrl={`${appUrl()}/help/${session.workspace.slug}/articles`}
    />
  )
}
