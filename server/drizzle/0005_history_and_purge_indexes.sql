DROP INDEX "game_daily_snapshots_day_idx";--> statement-breakpoint
DROP INDEX "game_description_snapshots_observed_idx";--> statement-breakpoint
DROP INDEX "game_image_archives_observed_idx";--> statement-breakpoint
DROP INDEX "game_update_events_observed_idx";--> statement-breakpoint
CREATE INDEX "contact_lookups_universe_idx" ON "contact_lookups" USING btree ("universe_id");--> statement-breakpoint
CREATE INDEX "game_annotations_universe_idx" ON "game_annotations" USING btree ("universe_id");--> statement-breakpoint
CREATE INDEX "insight_requests_universe_idx" ON "insight_requests" USING btree ("universe_id");--> statement-breakpoint
CREATE INDEX "game_daily_snapshots_day_idx" ON "game_daily_snapshots" USING btree ("day_ts");--> statement-breakpoint
CREATE INDEX "game_description_snapshots_observed_idx" ON "game_description_snapshots" USING btree ("observed_at");--> statement-breakpoint
CREATE INDEX "game_image_archives_observed_idx" ON "game_image_archives" USING btree ("observed_at");--> statement-breakpoint
CREATE INDEX "game_update_events_observed_idx" ON "game_update_events" USING btree ("observed_at");