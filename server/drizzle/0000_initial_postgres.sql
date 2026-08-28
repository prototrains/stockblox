CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "badge_stat_samples" (
	"badge_id" bigint NOT NULL,
	"universe_id" bigint NOT NULL,
	"day_ts" bigint NOT NULL,
	"awarded_count" bigint NOT NULL,
	"past_day_awarded_count" integer NOT NULL,
	"win_rate_percentage" double precision NOT NULL,
	CONSTRAINT "badge_stat_samples_badge_id_day_ts_pk" PRIMARY KEY("badge_id","day_ts")
);
--> statement-breakpoint
CREATE TABLE "badges" (
	"badge_id" bigint PRIMARY KEY NOT NULL,
	"universe_id" bigint NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"badge_created_at" bigint,
	"first_seen_at" bigint NOT NULL,
	"last_seen_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ccu_samples" (
	"universe_id" bigint NOT NULL,
	"sampled_at" bigint NOT NULL,
	"ccu" integer NOT NULL,
	CONSTRAINT "ccu_samples_universe_id_sampled_at_pk" PRIMARY KEY("universe_id","sampled_at")
);
--> statement-breakpoint
CREATE TABLE "contact_lookups" (
	"user_id" text NOT NULL,
	"universe_id" bigint NOT NULL,
	"fetched_at" bigint NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "contact_lookups_user_id_universe_id_pk" PRIMARY KEY("user_id","universe_id")
);
--> statement-breakpoint
CREATE TABLE "discovered_ids" (
	"universe_id" bigint PRIMARY KEY NOT NULL,
	"first_seen_at" bigint NOT NULL,
	"last_refreshed_at" bigint,
	"info_due_at" bigint DEFAULT 0 NOT NULL,
	"votes_due_at" bigint,
	"icon_due_at" bigint,
	"banner_due_at" bigint,
	"refresh_tier" text,
	"missing_streak" integer DEFAULT 0 NOT NULL,
	"missing_since" bigint
);
--> statement-breakpoint
CREATE TABLE "filter_presets" (
	"user_id" text NOT NULL,
	"id" integer NOT NULL,
	"name" text NOT NULL,
	"filters" jsonb NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "filter_presets_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "folder_items" (
	"user_id" text NOT NULL,
	"folder_id" integer NOT NULL,
	"universe_id" bigint NOT NULL,
	"added_at" bigint NOT NULL,
	CONSTRAINT "folder_items_user_id_folder_id_universe_id_pk" PRIMARY KEY("user_id","folder_id","universe_id")
);
--> statement-breakpoint
CREATE TABLE "folders" (
	"user_id" text NOT NULL,
	"id" integer NOT NULL,
	"name" text NOT NULL,
	"color" text DEFAULT '#64748b' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "folders_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "game_annotations" (
	"user_id" text NOT NULL,
	"universe_id" bigint NOT NULL,
	"watched_at" bigint,
	"ignored_at" bigint,
	"note" text,
	"status" text,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "game_annotations_user_id_universe_id_pk" PRIMARY KEY("user_id","universe_id")
);
--> statement-breakpoint
CREATE TABLE "game_daily_snapshots" (
	"universe_id" bigint NOT NULL,
	"day_ts" bigint NOT NULL,
	"name" text NOT NULL,
	"thumbnail_url" text,
	"genre" text NOT NULL,
	"playing" integer NOT NULL,
	"visits" bigint NOT NULL,
	"favorited_count" bigint NOT NULL,
	"max_players" integer NOT NULL,
	"price" integer,
	"up_votes" bigint NOT NULL,
	"down_votes" bigint NOT NULL,
	"creator_id" bigint NOT NULL,
	"creator_name" text NOT NULL,
	"creator_type" text NOT NULL,
	"creator_verified" boolean NOT NULL,
	"updated_at" bigint,
	CONSTRAINT "game_daily_snapshots_universe_id_day_ts_pk" PRIMARY KEY("universe_id","day_ts")
);
--> statement-breakpoint
CREATE TABLE "game_description_snapshots" (
	"universe_id" bigint NOT NULL,
	"observed_at" bigint NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "game_description_snapshots_universe_id_observed_at_pk" PRIMARY KEY("universe_id","observed_at")
);
--> statement-breakpoint
CREATE TABLE "game_update_events" (
	"universe_id" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"observed_at" bigint NOT NULL,
	"changed_fields" jsonb,
	CONSTRAINT "game_update_events_universe_id_updated_at_pk" PRIMARY KEY("universe_id","updated_at")
);
--> statement-breakpoint
CREATE TABLE "game_scores" (
	"universe_id" bigint PRIMARY KEY NOT NULL,
	"acquisition_score" double precision,
	"growth_score" double precision,
	"undervalued_score" double precision,
	"engagement_score" double precision,
	"activity_score" double precision,
	"monetization_score" double precision,
	"risk_score" double precision,
	"estimated_monthly_usd" integer,
	"estimated_session_minutes" integer,
	"valuation_tier" text,
	"price_range_low" integer,
	"price_range_high" integer,
	"estimated_dau" integer,
	"estimated_dau_low" integer,
	"estimated_dau_high" integer,
	"dau_confidence" text,
	"estimated_new_players_per_day" integer,
	"retention_d_1_pct" double precision,
	"retention_d_7_pct" double precision,
	"retention_d_30_pct" double precision,
	"retention_confidence" text,
	"computed_at" bigint NOT NULL,
	"stale_at" bigint
);
--> statement-breakpoint
CREATE TABLE "games" (
	"universe_id" bigint PRIMARY KEY NOT NULL,
	"root_place_id" bigint DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"creator_id" bigint DEFAULT 0 NOT NULL,
	"creator_name" text DEFAULT '' NOT NULL,
	"creator_type" text DEFAULT 'User' NOT NULL,
	"creator_verified" boolean DEFAULT false NOT NULL,
	"genre" text DEFAULT 'All' NOT NULL,
	"playing" integer DEFAULT 0 NOT NULL,
	"visits" bigint DEFAULT 0 NOT NULL,
	"favorited_count" bigint DEFAULT 0 NOT NULL,
	"max_players" integer DEFAULT 0 NOT NULL,
	"price" integer,
	"up_votes" bigint DEFAULT 0 NOT NULL,
	"down_votes" bigint DEFAULT 0 NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"icon_url" text,
	"thumbnail_url" text,
	"peak_ccu" integer DEFAULT 0 NOT NULL,
	"first_populated_at" bigint NOT NULL,
	"info_fetched_at" bigint,
	"votes_fetched_at" bigint,
	"icon_fetched_at" bigint,
	"banner_fetched_at" bigint,
	"badges_sampled_at" bigint,
	"description_tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', coalesce("description", ''))) STORED
);
--> statement-breakpoint
CREATE TABLE "group_member_samples" (
	"group_id" bigint NOT NULL,
	"day_ts" bigint NOT NULL,
	"member_count" integer NOT NULL,
	CONSTRAINT "group_member_samples_group_id_day_ts_pk" PRIMARY KEY("group_id","day_ts")
);
--> statement-breakpoint
CREATE TABLE "insight_artifacts" (
	"universe_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"generated_at" bigint NOT NULL,
	"model_id" text NOT NULL,
	"prompt_version" integer NOT NULL,
	"content" jsonb,
	"raw_content" text,
	"error_message" text,
	"prompt_tokens" integer,
	"completion_tokens" integer,
	"heuristic_monthly_usd" integer,
	CONSTRAINT "insight_artifacts_universe_id_kind_pk" PRIMARY KEY("universe_id","kind")
);
--> statement-breakpoint
CREATE TABLE "insight_requests" (
	"user_id" text NOT NULL,
	"universe_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"requested_at" bigint NOT NULL,
	CONSTRAINT "insight_requests_user_id_universe_id_kind_pk" PRIMARY KEY("user_id","universe_id","kind")
);
--> statement-breakpoint
CREATE TABLE "keywords" (
	"term" text PRIMARY KEY NOT NULL,
	"added_at" bigint NOT NULL,
	"last_used_at" bigint,
	"times_used" integer DEFAULT 0 NOT NULL,
	"total_results" integer DEFAULT 0 NOT NULL,
	"new_results" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offer_access" (
	"offer_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"username" text NOT NULL,
	"unlocked_at" bigint NOT NULL,
	"last_seen_at" bigint NOT NULL,
	CONSTRAINT "offer_access_offer_id_user_id_pk" PRIMARY KEY("offer_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "offer_messages" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "offer_messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"offer_id" integer NOT NULL,
	"author_user_id" text NOT NULL,
	"author_username" text NOT NULL,
	"body" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offer_versions" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "offer_versions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"offer_id" integer NOT NULL,
	"author_user_id" text NOT NULL,
	"author_username" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"percentage" integer NOT NULL,
	"payment_kind" text NOT NULL,
	"payment_amount" integer NOT NULL,
	"payment_note" text DEFAULT '' NOT NULL,
	"provide_live_ops" boolean NOT NULL,
	"deal_info" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "offers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"public_id" text NOT NULL,
	"universe_id" bigint NOT NULL,
	"initiator_user_id" text NOT NULL,
	"initiator_username" text NOT NULL,
	"initiator_contact" text DEFAULT '' NOT NULL,
	"password_hash" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"last_activity_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scrape_frontier" (
	"id" bigint PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "scrape_frontier_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"token" text NOT NULL,
	"depth" integer DEFAULT 0 NOT NULL,
	"enqueued_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stat_totals" (
	"id" integer PRIMARY KEY NOT NULL,
	"indexed" integer NOT NULL,
	"total_playing" integer NOT NULL,
	"ccu_samples" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_avatars" (
	"user_id" text PRIMARY KEY NOT NULL,
	"avatar_data" "bytea" NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "folder_items" ADD CONSTRAINT "folder_items_user_id_folder_id_folders_user_id_id_fk" FOREIGN KEY ("user_id","folder_id") REFERENCES "public"."folders"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_scores" ADD CONSTRAINT "game_scores_universe_id_games_universe_id_fk" FOREIGN KEY ("universe_id") REFERENCES "public"."games"("universe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_access" ADD CONSTRAINT "offer_access_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_messages" ADD CONSTRAINT "offer_messages_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_versions" ADD CONSTRAINT "offer_versions_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "badge_stat_samples_universe_day_idx" ON "badge_stat_samples" USING btree ("universe_id","day_ts");--> statement-breakpoint
CREATE INDEX "badge_stat_samples_day_idx" ON "badge_stat_samples" USING btree ("day_ts");--> statement-breakpoint
CREATE INDEX "badges_universe_idx" ON "badges" USING btree ("universe_id");--> statement-breakpoint
CREATE INDEX "ccu_samples_sampled_at_idx" ON "ccu_samples" USING btree ("sampled_at");--> statement-breakpoint
CREATE INDEX "discovered_info_due_idx" ON "discovered_ids" USING btree ("info_due_at");--> statement-breakpoint
CREATE INDEX "discovered_votes_due_idx" ON "discovered_ids" USING btree ("votes_due_at");--> statement-breakpoint
CREATE INDEX "discovered_icon_due_idx" ON "discovered_ids" USING btree ("icon_due_at");--> statement-breakpoint
CREATE INDEX "discovered_banner_due_idx" ON "discovered_ids" USING btree ("banner_due_at");--> statement-breakpoint
CREATE INDEX "discovered_refresh_tier_idx" ON "discovered_ids" USING btree ("refresh_tier");--> statement-breakpoint
CREATE INDEX "filter_presets_user_idx" ON "filter_presets" USING btree ("user_id","name");--> statement-breakpoint
CREATE INDEX "folder_items_universe_idx" ON "folder_items" USING btree ("universe_id");--> statement-breakpoint
CREATE INDEX "folders_user_idx" ON "folders" USING btree ("user_id","name");--> statement-breakpoint
CREATE INDEX "game_annotations_watched_idx" ON "game_annotations" USING btree ("user_id","watched_at");--> statement-breakpoint
CREATE INDEX "game_annotations_ignored_idx" ON "game_annotations" USING btree ("user_id","ignored_at");--> statement-breakpoint
CREATE INDEX "game_annotations_status_idx" ON "game_annotations" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "game_daily_snapshots_day_idx" ON "game_daily_snapshots" USING btree ("universe_id","day_ts" desc);--> statement-breakpoint
CREATE INDEX "game_description_snapshots_observed_idx" ON "game_description_snapshots" USING btree ("universe_id","observed_at" desc);--> statement-breakpoint
CREATE INDEX "game_update_events_observed_idx" ON "game_update_events" USING btree ("universe_id","observed_at" desc);--> statement-breakpoint
CREATE INDEX "game_scores_acquisition_idx" ON "game_scores" USING btree ("acquisition_score");--> statement-breakpoint
CREATE INDEX "game_scores_growth_idx" ON "game_scores" USING btree ("growth_score");--> statement-breakpoint
CREATE INDEX "game_scores_undervalued_idx" ON "game_scores" USING btree ("undervalued_score");--> statement-breakpoint
CREATE INDEX "game_scores_stale_idx" ON "game_scores" USING btree ("stale_at");--> statement-breakpoint
CREATE INDEX "games_playing_idx" ON "games" USING btree ("playing") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_visits_idx" ON "games" USING btree ("visits") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_favorited_idx" ON "games" USING btree ("favorited_count") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_up_votes_idx" ON "games" USING btree ("up_votes") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_first_populated_idx" ON "games" USING btree ("first_populated_at") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_created_at_idx" ON "games" USING btree ("created_at") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_updated_at_idx" ON "games" USING btree ("updated_at") WHERE ("info_fetched_at" is not null and "votes_fetched_at" is not null and "icon_fetched_at" is not null and "banner_fetched_at" is not null);--> statement-breakpoint
CREATE INDEX "games_info_fetched_idx" ON "games" USING btree ("info_fetched_at");--> statement-breakpoint
CREATE INDEX "games_votes_fetched_idx" ON "games" USING btree ("votes_fetched_at");--> statement-breakpoint
CREATE INDEX "games_icon_fetched_idx" ON "games" USING btree ("icon_fetched_at");--> statement-breakpoint
CREATE INDEX "games_banner_fetched_idx" ON "games" USING btree ("banner_fetched_at");--> statement-breakpoint
CREATE INDEX "games_badge_due_idx" ON "games" USING btree ("badges_sampled_at") WHERE ("info_fetched_at" is not null and ("playing" > 0 or "peak_ccu" > 0));--> statement-breakpoint
CREATE INDEX "games_genre_idx" ON "games" USING btree ("genre");--> statement-breakpoint
CREATE INDEX "games_creator_idx" ON "games" USING btree ("creator_id");--> statement-breakpoint
CREATE INDEX "games_name_trgm_idx" ON "games" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "games_creator_name_trgm_idx" ON "games" USING gin ("creator_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "games_description_tsv_idx" ON "games" USING gin ("description_tsv");--> statement-breakpoint
CREATE INDEX "group_member_samples_day_idx" ON "group_member_samples" USING btree ("day_ts");--> statement-breakpoint
CREATE INDEX "keywords_last_used_idx" ON "keywords" USING btree ("last_used_at");--> statement-breakpoint
CREATE INDEX "keywords_times_used_idx" ON "keywords" USING btree ("times_used");--> statement-breakpoint
CREATE INDEX "offer_access_user_idx" ON "offer_access" USING btree ("user_id","last_seen_at");--> statement-breakpoint
CREATE INDEX "offer_messages_offer_idx" ON "offer_messages" USING btree ("offer_id","created_at");--> statement-breakpoint
CREATE INDEX "offer_versions_offer_idx" ON "offer_versions" USING btree ("offer_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "offers_public_id_idx" ON "offers" USING btree ("public_id");--> statement-breakpoint
CREATE INDEX "offers_initiator_idx" ON "offers" USING btree ("initiator_user_id","last_activity_at");--> statement-breakpoint
CREATE INDEX "offers_universe_idx" ON "offers" USING btree ("universe_id","last_activity_at");--> statement-breakpoint
CREATE UNIQUE INDEX "frontier_kind_token_idx" ON "scrape_frontier" USING btree ("kind","token");--> statement-breakpoint
CREATE INDEX "frontier_dispatch_idx" ON "scrape_frontier" USING btree ("kind","depth","id");