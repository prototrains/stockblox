ALTER TABLE "ccu_samples" RENAME COLUMN "sampled_at" TO "hour_ts";--> statement-breakpoint
ALTER TABLE "ccu_samples" RENAME COLUMN "ccu" TO "peak_ccu";--> statement-breakpoint
ALTER TABLE "ccu_samples" RENAME CONSTRAINT "ccu_samples_universe_id_sampled_at_pk" TO "ccu_samples_universe_id_hour_ts_pk";--> statement-breakpoint
ALTER INDEX "ccu_samples_sampled_at_idx" RENAME TO "ccu_samples_hour_ts_idx";
