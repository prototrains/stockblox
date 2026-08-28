import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import { readAvatar, storeAvatar } from "@server/api/avatar/service"
import { trimmedString } from "@server/api/validation"

const MAX_USER_ID_LENGTH = 64

const avatarUserParam = t.Object({
  userId: trimmedString({ minLength: 1, maxLength: MAX_USER_ID_LENGTH }),
})

const avatarUploadBody = t.Object({
  avatar: t.File({
    maxSize: "10m",
    error: "The avatar image must be under 10 MB.",
  }),
})

export const avatarPublicRoutes = new Elysia({
  name: "avatar-public",
  prefix: "/api/avatars",
}).get(
  "/:userId",
  async ({ params, request }) => {
    const avatar = await readAvatar(params.userId)
    const entityTag = `"${avatar.updatedAt}"`
    const cacheHeaders = {
      "cache-control": "public, no-cache",
      etag: entityTag,
    }
    if (request.headers.get("if-none-match") === entityTag) {
      return new Response(null, { status: 304, headers: cacheHeaders })
    }
    return new Response(avatar.data, {
      headers: { ...cacheHeaders, "content-type": "image/webp" },
    })
  },
  { params: avatarUserParam }
)

export const avatarPrivateRoutes = new Elysia({
  name: "avatar-private",
  prefix: "/api/me/avatar",
})
  .use(authMacro)
  .post(
    "/",
    async ({ body, userId }) => ({
      updatedAt: await storeAvatar(userId, body.avatar),
    }),
    { auth: true, body: avatarUploadBody }
  )
