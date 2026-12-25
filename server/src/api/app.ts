import { cors } from "@elysiajs/cors"
import { Elysia } from "elysia"

import {
  avatarPrivateRoutes,
  avatarPublicRoutes,
} from "@server/api/avatar/routes"
import { foldersRoutes } from "@server/api/folders/routes"
import { gamesRoutes } from "@server/api/games/routes"
import { insightsRoutes } from "@server/api/insights/routes"
import { libraryRoutes } from "@server/api/library/routes"
import { EXPOSED_RESPONSE_HEADERS, httpLifecycle } from "@server/api/lifecycle"
import { myOffersRoutes, offerRoomRoutes } from "@server/api/offers/routes"
import { presetsRoutes } from "@server/api/presets/routes"
import { requestGuard } from "@server/api/request-guard"
import { voiceRoutes } from "@server/api/voice/routes"
import { config } from "@server/config"

export const app = new Elysia()
  .use(
    cors({
      origin: config.clientOrigin,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
      exposeHeaders: EXPOSED_RESPONSE_HEADERS,
      credentials: false,
    })
  )
  .use(httpLifecycle)
  .use(requestGuard)
  .get("/health", () => ({
    status: "ok" as const,
    uptimeSeconds: Math.round(process.uptime()),
  }))
  .use(gamesRoutes)
  .use(insightsRoutes)
  .use(libraryRoutes)
  .use(foldersRoutes)
  .use(presetsRoutes)
  .use(myOffersRoutes)
  .use(offerRoomRoutes)
  .use(avatarPublicRoutes)
  .use(avatarPrivateRoutes)
  .use(voiceRoutes)

export type App = typeof app
