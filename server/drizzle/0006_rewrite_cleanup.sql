ALTER TABLE "game_scores" RENAME COLUMN "retention_d_1_pct" TO "retention_d1_pct";--> statement-breakpoint
ALTER TABLE "game_scores" RENAME COLUMN "retention_d_7_pct" TO "retention_d7_pct";--> statement-breakpoint
ALTER TABLE "game_scores" RENAME COLUMN "retention_d_30_pct" TO "retention_d30_pct";--> statement-breakpoint
ALTER TABLE "game_update_events" DROP COLUMN "changed_fields";--> statement-breakpoint
ALTER TABLE "offer_access" DROP COLUMN "username";--> statement-breakpoint
ALTER TABLE "offers" ALTER COLUMN "initiator_contact" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "offers" ALTER COLUMN "initiator_contact" DROP NOT NULL;--> statement-breakpoint
UPDATE "offers" SET "initiator_contact" = NULL WHERE "initiator_contact" = '';--> statement-breakpoint
ALTER TABLE "offer_versions" ALTER COLUMN "payment_note" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "offer_versions" ALTER COLUMN "payment_note" DROP NOT NULL;--> statement-breakpoint
UPDATE "offer_versions" SET "payment_note" = NULL WHERE "payment_note" = '';--> statement-breakpoint
ALTER TABLE "insight_artifacts" ADD COLUMN "state" jsonb;--> statement-breakpoint
UPDATE "insight_artifacts" SET "state" = CASE WHEN "status" = 'error' THEN jsonb_build_object('status', 'error', 'message', coalesce(nullif("error_message", ''), 'The previous run failed. Generate again to retry.')) ELSE jsonb_build_object('status', "status") END;--> statement-breakpoint
ALTER TABLE "insight_artifacts" ALTER COLUMN "state" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "insight_artifacts" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "insight_artifacts" DROP COLUMN "raw_content";--> statement-breakpoint
ALTER TABLE "insight_artifacts" DROP COLUMN "error_message";--> statement-breakpoint
ALTER TABLE "insight_artifacts" DROP COLUMN "prompt_tokens";--> statement-breakpoint
ALTER TABLE "insight_artifacts" DROP COLUMN "completion_tokens";--> statement-breakpoint
ALTER TABLE "insight_artifacts" DROP COLUMN "heuristic_monthly_usd";--> statement-breakpoint
DELETE FROM "stat_totals" WHERE "id" <> 1;--> statement-breakpoint
ALTER TABLE "stat_totals" ALTER COLUMN "id" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "stat_totals" ADD CONSTRAINT "stat_totals_singleton" CHECK ("stat_totals"."id" = 1);
