ALTER TABLE "discovered_ids" ADD COLUMN "monetization_due_at" bigint;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "primary_genre" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "subgenre" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "vip_servers_allowed" boolean;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "game_pass_count" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "developer_product_count" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "monetization_fetched_at" bigint;--> statement-breakpoint
CREATE INDEX "discovered_monetization_due_idx" ON "discovered_ids" USING btree ("monetization_due_at");