import { Elysia, t } from "elysia"

import { authMacro } from "@server/api/auth"
import { generateInsight, readInsight } from "@server/api/insights/service"
import { enforceRateLimit } from "@server/api/lifecycle"
import { universeIdParam } from "@server/api/validation"

const generateBody = t.Object({ force: t.Optional(t.Boolean()) })

export const insightsRoutes = new Elysia({
  name: "insights",
  prefix: "/api/games",
})
  .use(authMacro)
  .get(
    "/:universeId/ai",
    ({ params }) => readInsight(params.universeId, "analysis"),
    { auth: true, params: universeIdParam }
  )
  .post(
    "/:universeId/ai/generate",
    ({ body, params, set, userId }) => {
      enforceRateLimit("insightsGeneration", userId, set.headers)
      return generateInsight(
        userId,
        params.universeId,
        "analysis",
        body.force ?? false
      )
    },
    { auth: true, params: universeIdParam, body: generateBody }
  )
  .get(
    "/:universeId/revenue",
    ({ params }) => readInsight(params.universeId, "revenue"),
    { auth: true, params: universeIdParam }
  )
  .post(
    "/:universeId/revenue/generate",
    ({ body, params, set, userId }) => {
      enforceRateLimit("insightsGeneration", userId, set.headers)
      return generateInsight(
        userId,
        params.universeId,
        "revenue",
        body.force ?? false
      )
    },
    { auth: true, params: universeIdParam, body: generateBody }
  )
