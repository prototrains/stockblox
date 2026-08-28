import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import {
  addToFolder,
  createFolder,
  deleteFolder,
  getFolderGames,
  listFolders,
  removeFromFolder,
  updateFolder,
} from "@server/api/folders/service"
import {
  surrogateIdSchema,
  trimmedString,
  universeIdSchema,
} from "@server/api/validation"
import { FOLDER_LIMITS } from "@shared/folders"

const HEX_COLOR_PATTERN = String.raw`^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$`

const folderListQuery = t.Object({
  universeId: t.Optional(universeIdSchema),
})

const folderParam = t.Object({
  folderId: surrogateIdSchema,
})

const folderItemParam = t.Object({
  folderId: surrogateIdSchema,
  universeId: universeIdSchema,
})

const folderBody = t.Object({
  name: trimmedString({ minLength: 1, maxLength: FOLDER_LIMITS.nameLength }),
  color: t.Optional(t.String({ pattern: HEX_COLOR_PATTERN })),
})

export const foldersRoutes = new Elysia({
  name: "folders",
  prefix: "/api/me/folders",
})
  .use(authMacro)
  .get(
    "/",
    async ({ userId, query }) => ({
      items: await listFolders(userId, query.universeId),
    }),
    { auth: true, query: folderListQuery }
  )
  .post(
    "/",
    ({ userId, body }) => createFolder(userId, body.name, body.color),
    {
      auth: true,
      body: folderBody,
    }
  )
  .put(
    "/:folderId",
    ({ userId, params, body }) =>
      updateFolder(userId, params.folderId, body.name, body.color),
    { auth: true, params: folderParam, body: folderBody }
  )
  .delete(
    "/:folderId",
    async ({ userId, params }) => {
      await deleteFolder(userId, params.folderId)
      return { id: params.folderId }
    },
    { auth: true, params: folderParam }
  )
  .get(
    "/:folderId/games",
    ({ userId, params }) => getFolderGames(userId, params.folderId),
    { auth: true, params: folderParam }
  )
  .put(
    "/:folderId/games/:universeId",
    ({ userId, params }) =>
      addToFolder(userId, params.folderId, params.universeId),
    { auth: true, params: folderItemParam }
  )
  .delete(
    "/:folderId/games/:universeId",
    ({ userId, params }) =>
      removeFromFolder(userId, params.folderId, params.universeId),
    { auth: true, params: folderItemParam }
  )
