import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import {
  createPreset,
  deletePreset,
  listPresets,
} from "@server/api/presets/service"
import {
  filterSnapshotSchema,
  surrogateIdSchema,
  trimmedString,
} from "@server/api/validation"

const MAX_PRESET_NAME_LENGTH = 80

const presetParam = t.Object({
  presetId: surrogateIdSchema,
})

const presetBody = t.Object({
  name: trimmedString({ minLength: 1, maxLength: MAX_PRESET_NAME_LENGTH }),
  filters: filterSnapshotSchema,
})

export const presetsRoutes = new Elysia({
  name: "presets",
  prefix: "/api/me/presets",
})
  .use(authMacro)
  .get("/", async ({ userId }) => ({ items: await listPresets(userId) }), {
    auth: true,
  })
  .post(
    "/",
    ({ userId, body }) => createPreset(userId, body.name, body.filters),
    { auth: true, body: presetBody }
  )
  .delete(
    "/:presetId",
    async ({ userId, params }) => {
      await deletePreset(userId, params.presetId)
      return { id: params.presetId }
    },
    { auth: true, params: presetParam }
  )
