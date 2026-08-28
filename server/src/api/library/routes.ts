import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import {
  listDeals,
  listIgnored,
  listLibrary,
  listWatchlist,
  updateLibraryEntry,
} from "@server/api/library/service"
import {
  literalUnion,
  trimmedString,
  universeIdParam,
} from "@server/api/validation"
import { ACQUISITION_STATUSES } from "@shared/deals"

const MAX_NOTE_LENGTH = 4000

const noteBody = t.Object({
  note: trimmedString({ maxLength: MAX_NOTE_LENGTH }),
})

const statusBody = t.Object({ status: literalUnion(ACQUISITION_STATUSES) })

export const libraryRoutes = new Elysia({ name: "library", prefix: "/api/me" })
  .use(authMacro)
  .get(
    "/library",
    async ({ userId }) => ({ items: await listLibrary(userId) }),
    {
      auth: true,
    }
  )
  .put(
    "/library/:universeId/watch",
    ({ userId, params }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "watched",
        value: true,
      }),
    { auth: true, params: universeIdParam }
  )
  .delete(
    "/library/:universeId/watch",
    ({ userId, params }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "watched",
        value: false,
      }),
    { auth: true, params: universeIdParam }
  )
  .put(
    "/library/:universeId/ignore",
    ({ userId, params }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "ignored",
        value: true,
      }),
    { auth: true, params: universeIdParam }
  )
  .delete(
    "/library/:universeId/ignore",
    ({ userId, params }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "ignored",
        value: false,
      }),
    { auth: true, params: universeIdParam }
  )
  .put(
    "/library/:universeId/note",
    ({ userId, params, body }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "note",
        value: body.note,
      }),
    { auth: true, params: universeIdParam, body: noteBody }
  )
  .put(
    "/library/:universeId/status",
    ({ userId, params, body }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "status",
        value: body.status,
      }),
    { auth: true, params: universeIdParam, body: statusBody }
  )
  .delete(
    "/library/:universeId/status",
    ({ userId, params }) =>
      updateLibraryEntry(userId, params.universeId, {
        field: "status",
        value: null,
      }),
    { auth: true, params: universeIdParam }
  )
  .get(
    "/watchlist",
    async ({ userId }) => ({ items: await listWatchlist(userId) }),
    { auth: true }
  )
  .get(
    "/ignored",
    async ({ userId }) => ({ items: await listIgnored(userId) }),
    { auth: true }
  )
  .get("/deals", async ({ userId }) => ({ items: await listDeals(userId) }), {
    auth: true,
  })
