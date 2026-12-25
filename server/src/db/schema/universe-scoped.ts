import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core"

import { badgeStatSamples, badges } from "@server/db/schema/badges"
import { ccuSamples } from "@server/db/schema/ccu-samples"
import { contactLookups } from "@server/db/schema/contact-lookups"
import { discoveredIds } from "@server/db/schema/discovered-ids"
import { folderItems } from "@server/db/schema/folders"
import { gameAnnotations } from "@server/db/schema/game-annotations"
import {
  gameDailySnapshots,
  gameDescriptionSnapshots,
  gameImageArchives,
  gameUpdateEvents,
} from "@server/db/schema/game-history"
import { gameScoreDetails } from "@server/db/schema/game-score-details"
import { gameScores } from "@server/db/schema/game-scores"
import { games } from "@server/db/schema/games"
import { insightArtifacts } from "@server/db/schema/insight-artifacts"
import { insightRequests } from "@server/db/schema/insight-requests"

export type UniverseScopedTable = PgTable & { universeId: AnyPgColumn }

export const UNIVERSE_SCOPED_TABLES: readonly UniverseScopedTable[] = [
  ccuSamples,
  badgeStatSamples,
  badges,
  gameDailySnapshots,
  gameDescriptionSnapshots,
  gameImageArchives,
  gameUpdateEvents,
  folderItems,
  gameAnnotations,
  insightArtifacts,
  insightRequests,
  contactLookups,
  gameScoreDetails,
  gameScores,
  games,
  discoveredIds,
]
