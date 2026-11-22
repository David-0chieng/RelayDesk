import { openApiDocument } from "@/lib/docs/api/openapi"
import { siteUrl } from "@/lib/docs/urls"

export const dynamic = "force-static"

/** The REST API as OpenAPI 3.1, for Postman, code generators and AI tools. */
export function GET() {
  return Response.json(openApiDocument({ siteUrl: siteUrl() }), { headers: { "Access-Control-Allow-Origin": "*" } })
}
