CREATE TABLE "game_image_archives" (
	"universe_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"observed_at" bigint NOT NULL,
	"source_url" text NOT NULL,
	"object_key" text NOT NULL,
	CONSTRAINT "game_image_archives_universe_id_kind_observed_at_pk" PRIMARY KEY("universe_id","kind","observed_at")
);
--> statement-breakpoint
ALTER TABLE "game_daily_snapshots" ADD COLUMN "icon_url" text;--> statement-breakpoint
ALTER TABLE "game_daily_snapshots" ADD COLUMN "primary_genre" text;--> statement-breakpoint
ALTER TABLE "game_daily_snapshots" ADD COLUMN "subgenre" text;--> statement-breakpoint
ALTER TABLE "game_daily_snapshots" ADD COLUMN "vip_servers_allowed" boolean;--> statement-breakpoint
ALTER TABLE "game_daily_snapshots" ADD COLUMN "game_pass_count" integer;--> statement-breakpoint
ALTER TABLE "game_daily_snapshots" ADD COLUMN "developer_product_count" integer;--> statement-breakpoint
CREATE INDEX "game_image_archives_observed_idx" ON "game_image_archives" USING btree ("universe_id","kind","observed_at" desc);