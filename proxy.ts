import { NextResponse, type NextRequest } from "next/server"

// Optimistic check only: no cookie means no session, so skip straight to sign-in.
// Every page and API route still verifies the session against the database.
export function proxy(request: NextRequest) {
  const hasSessionCookie = request.cookies.has("rd_session") || request.cookies.has("__Host-rd_session")
  if (hasSessionCookie) return NextResponse.next()

  const { pathname, search } = request.nextUrl
  const url = new URL("/login", request.url)
  url.searchParams.set("next", pathname + search)
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    "/inbox/:path*",
    "/customers/:path*",
    "/analytics/:path*",
    "/reports/:path*",
    "/settings/:path*",
    "/help-center/:path*",
  ],
}
