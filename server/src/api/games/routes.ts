import { Elysia } from "elysia"

import { authMacro } from "@server/api/auth"
import { listBestBuys } from "@server/api/games/best-buys"
import { getContact, refreshContact } from "@server/api/games/contact"
import {
  getHistoricalSnapshot,
  listSnapshotDays,
} from "@server/api/games/history"
import { listGames } from "@server/api/games/list"
import {
  bestBuysQuery,
  ccuQuery,
  gamesListQuery,
  historyDayQuery,
} from "@server/api/games/schemas"
import { getScore } from "@server/api/games/score"
import { getCreatorPortfolio } from "@server/api/games/portfolio"
import {
  getCcuCandles,
  getDailySeries,
  getHourlyVisits,
} from "@server/api/games/series"
import { getCcuHistory, getGame, getGenres } from "@server/api/games/service"
import { getDashboardStats } from "@server/api/games/stats"
import { enforceRateLimit } from "@server/api/lifecycle"
import { universeIdParam } from "@server/api/validation"
import { DEFAULT_CCU_RANGE } from "@shared/games"

export const gamesRoutes = new Elysia({ name: "games", prefix: "/api/games" })
  .use(authMacro)
  .get("/", ({ query, userId }) => listGames(query, userId), {
    auth: true,
    query: gamesListQuery,
  })
  .get("/genres", async () => ({ items: await getGenres() }), { auth: true })
  .get("/stats", () => getDashboardStats(), { auth: true })
  .get("/best-buys", ({ query, userId }) => listBestBuys(query, userId), {
    auth: true,
    query: bestBuysQuery,
  })
  .get("/:universeId", ({ params }) => getGame(params.universeId), {
    auth: true,
    params: universeIdParam,
  })
  .get(
    "/:universeId/ccu/candles",
    async ({ params }) => ({
      candles: await getCcuCandles(params.universeId),
    }),
    { auth: true, params: universeIdParam }
  )
  .get(
    "/:universeId/ccu",
    async ({ params, query }) => {
      const range = query.range ?? DEFAULT_CCU_RANGE
      return { range, points: await getCcuHistory(params.universeId, range) }
    },
    { auth: true, params: universeIdParam, query: ccuQuery }
  )
  .get(
    "/:universeId/series",
    async ({ params }) => ({
      points: await getDailySeries(params.universeId),
      hourlyVisits: await getHourlyVisits(params.universeId),
    }),
    { auth: true, params: universeIdParam }
  )
  .get("/:universeId/score", ({ params }) => getScore(params.universeId), {
    auth: true,
    params: universeIdParam,
  })
  .get(
    "/:universeId/portfolio",
    async ({ params }) => ({
      portfolio: await getCreatorPortfolio(params.universeId),
    }),
    { auth: true, params: universeIdParam }
  )
  .get(
    "/:universeId/history",
    ({ params, query }) => getHistoricalSnapshot(params.universeId, query.at),
    { auth: true, params: universeIdParam, query: historyDayQuery }
  )
  .get(
    "/:universeId/history/dates",
    ({ params }) => listSnapshotDays(params.universeId),
    { auth: true, params: universeIdParam }
  )
  .get(
    "/:universeId/contact",
    ({ params, userId }) => getContact(userId, params.universeId),
    { auth: true, params: universeIdParam }
  )
  .post(
    "/:universeId/contact",
    async ({ params, set, userId }) => {
      enforceRateLimit("contactRefresh", userId, set.headers)
      return refreshContact(userId, params.universeId)
    },
    { auth: true, params: universeIdParam }
  )
