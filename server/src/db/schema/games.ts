import { sql } from "drizzle-orm"
import {
  boolean,
  customType,
  index,
  integer,
  pgTable,
  text,
} from "drizzle-orm/pg-core"

import { epochMs, largeCount, robloxId } from "@server/db/schema/columns"
import type { CreatorType } from "@shared/games"

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector"
  },
})

export const displayableGame = sql`("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null)`

export const badgeSampleEligibleGame = sql`("info_fetched_at" is not null and ("playing" > 0 or "peak_ccu" > 0))`

export const gameLikeRatio = sql<number>`(case when "up_votes" + "down_votes" = 0 then 0 else cast("up_votes" as double precision) / ("up_votes" + "down_votes") end)`

export const games = pgTable(
  "games",
  {
    universeId: robloxId().primaryKey(),
    rootPlaceId: robloxId().notNull().default(0),
    name: text().notNull(),
    description: text(),
    creatorId: robloxId().notNull().default(0),
    creatorName: text().notNull().default(""),
    creatorType: text().$type<CreatorType>().notNull().default("User"),
    creatorVerified: boolean().notNull().default(false),
    genre: text().notNull().default("All"),
    primaryGenre: text(),
    subgenre: text(),
    vipServersAllowed: boolean(),
    playing: integer().notNull().default(0),
    visits: largeCount().notNull().default(0),
    favoritedCount: largeCount().notNull().default(0),
    maxPlayers: integer().notNull().default(0),
    price: integer(),
    upVotes: largeCount().notNull().default(0),
    downVotes: largeCount().notNull().default(0),
    gamePassCount: integer(),
    developerProductCount: integer(),
    createdAt: epochMs(),
    updatedAt: epochMs(),
    iconUrl: text(),
    thumbnailUrl: text(),
    peakCcu: integer().notNull().default(0),
    firstPopulatedAt: epochMs().notNull(),
    infoFetchedAt: epochMs(),
    votesFetchedAt: epochMs(),
    iconFetchedAt: epochMs(),
    bannerFetchedAt: epochMs(),
    monetizationFetchedAt: epochMs(),
    badgesSampledAt: epochMs(),
    descriptionTsv: tsvector().generatedAlwaysAs(
      sql`to_tsvector('simple', coalesce("description", ''))`
    ),
  },
  (table) => [
    index("games_playing_idx").on(table.playing).where(displayableGame),
    index("games_peak_ccu_idx").on(table.peakCcu).where(displayableGame),
    index("games_visits_idx").on(table.visits).where(displayableGame),
    index("games_like_ratio_idx").on(gameLikeRatio).where(displayableGame),
    index("games_favorited_idx")
      .on(table.favoritedCount)
      .where(displayableGame),
    index("games_up_votes_idx").on(table.upVotes).where(displayableGame),
    index("games_first_populated_idx")
      .on(table.firstPopulatedAt)
      .where(displayableGame),
    index("games_created_at_idx").on(table.createdAt).where(displayableGame),
    index("games_updated_at_idx").on(table.updatedAt).where(displayableGame),
    index("games_info_fetched_idx").on(table.infoFetchedAt),
    index("games_votes_fetched_idx").on(table.votesFetchedAt),
    index("games_icon_fetched_idx").on(table.iconFetchedAt),
    index("games_banner_fetched_idx").on(table.bannerFetchedAt),
    index("games_badge_due_idx")
      .on(table.badgesSampledAt)
      .where(badgeSampleEligibleGame),
    index("games_genre_idx").on(table.genre),
    index("games_creator_idx").on(table.creatorId),
    index("games_name_trgm_idx").using("gin", table.name.op("gin_trgm_ops")),
    index("games_creator_name_trgm_idx").using(
      "gin",
      table.creatorName.op("gin_trgm_ops")
    ),
    index("games_description_tsv_idx").using("gin", table.descriptionTsv),
  ]
)
