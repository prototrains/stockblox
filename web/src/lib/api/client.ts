import { treaty, type Treaty } from "@elysiajs/eden"

import type { App } from "@server/api/app"

export const API_URL =
  import.meta.env["VITE_API_URL"] ?? "http://localhost:3001"

type SessionTokenReader = () => Promise<string | null>

let readSessionToken: SessionTokenReader = () => Promise.resolve(null)

export function setSessionTokenReader(read: SessionTokenReader): void {
  readSessionToken = read
}

async function authorizationHeader(): Promise<
  Record<string, string> | undefined
> {
  const token = await readSessionToken()
  return token === null ? undefined : { authorization: `Bearer ${token}` }
}

export const client: Treaty.Create<App> = treaty<App>(API_URL, {
  headers: authorizationHeader,
  parseDate: false,
})
