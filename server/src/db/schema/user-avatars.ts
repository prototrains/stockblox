import { customType, pgTable, text } from "drizzle-orm/pg-core"

import { epochMs } from "@server/db/schema/columns"

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea"
  },
})

export const userAvatars = pgTable("user_avatars", {
  userId: text().primaryKey(),
  avatarData: bytea().notNull(),
  updatedAt: epochMs().notNull(),
})
