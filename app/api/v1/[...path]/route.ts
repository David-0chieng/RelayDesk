import { unknownEndpoint } from "@/lib/server/api-v1"

// Any address under /api/v1 that isn't an endpoint answers with the API's JSON 404, not a web page.
export const GET = unknownEndpoint
export const POST = unknownEndpoint
export const PUT = unknownEndpoint
export const PATCH = unknownEndpoint
export const DELETE = unknownEndpoint
