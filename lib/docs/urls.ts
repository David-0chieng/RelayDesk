import "server-only"

import { appUrl } from "@/lib/server/env"

/** This deployment's addresses, so every example in the docs works when pasted. */
export const siteUrl = () => appUrl()
export const apiBaseUrl = () => `${appUrl()}/api/v1`
export const widgetScriptUrl = () => `${appUrl()}/widget.js`
