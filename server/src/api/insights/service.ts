import { and, eq } from "drizzle-orm"

import { assertGameExists, requireGameRow } from "@server/api/games/service"
import { enforceSharedRateLimit } from "@server/api/lifecycle"
import { badRequest } from "@server/core/errors"
import { db } from "@server/db"
import { insightRequests } from "@server/db/schema/insight-requests"
import {
  assertGenerationAllowed,
  type ArtifactPayload,
} from "@server/insights/artifacts"
import type { InsightContentByKind } from "@server/insights/content"
import {
  insightRequestPolicy,
  isGenerationActive,
  readInsightPayload,
  startInsightGeneration,
} from "@server/insights/engine"
import { isLlmConfigured } from "@server/insights/llm"
import type { InsightKind } from "@shared/insights"

async function lastRequestedAtMs(
  userId: string,
  universeId: number,
  kind: InsightKind
): Promise<number | null> {
  const rows = await db
    .select({ requestedAt: insightRequests.requestedAt })
    .from(insightRequests)
    .where(
      and(
        eq(insightRequests.userId, userId),
        eq(insightRequests.universeId, universeId),
        eq(insightRequests.kind, kind)
      )
    )
  return rows[0]?.requestedAt ?? null
}

async function recordRequest(
  userId: string,
  universeId: number,
  kind: InsightKind,
  requestedAt: number
): Promise<void> {
  await db
    .insert(insightRequests)
    .values({ userId, universeId, kind, requestedAt })
    .onConflictDoUpdate({
      target: [
        insightRequests.userId,
        insightRequests.universeId,
        insightRequests.kind,
      ],
      set: { requestedAt },
    })
}

export async function readInsight<Kind extends InsightKind>(
  universeId: number,
  kind: Kind
): Promise<ArtifactPayload<InsightContentByKind[Kind]>> {
  await assertGameExists(universeId)
  return readInsightPayload(universeId, kind)
}

export async function generateInsight<Kind extends InsightKind>(
  userId: string,
  universeId: number,
  kind: Kind,
  force: boolean,
  headers: Record<string, string | number>
): Promise<ArtifactPayload<InsightContentByKind[Kind]>> {
  if (!isLlmConfigured()) {
    throw badRequest(
      "Insight generation is not configured: set YUNWU_API_KEY in the server environment."
    )
  }
  const game = await requireGameRow(universeId)
  const current = await readInsightPayload(universeId, kind)
  if (!force && current.status === "ready") return current

  const now = Date.now()
  assertGenerationAllowed(
    {
      isGenerating: isGenerationActive(universeId, kind),
      lastRequestedAtMs: await lastRequestedAtMs(userId, universeId, kind),
      ...insightRequestPolicy(kind),
    },
    now
  )
  enforceSharedRateLimit("insightsGeneration", userId, headers)
  await recordRequest(userId, universeId, kind, now)

  return {
    status: "generating",
    startedAtMs: await startInsightGeneration(game, kind),
    content: current.status === "ready" ? current.content : null,
  }
}
