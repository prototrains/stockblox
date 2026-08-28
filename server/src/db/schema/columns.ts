import { bigint } from "drizzle-orm/pg-core"

export function robloxId() {
  return bigint({ mode: "number" })
}

export function epochMs() {
  return bigint({ mode: "number" })
}

export function largeCount() {
  return bigint({ mode: "number" })
}
