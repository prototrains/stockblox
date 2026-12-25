CREATE TABLE "game_score_details" (
	"universe_id" bigint PRIMARY KEY NOT NULL,
	"computed_at" bigint NOT NULL,
	"result" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "published_games" (
	"universe_id" bigint PRIMARY KEY NOT NULL,
	"playing" integer NOT NULL,
	"pushed_at" bigint NOT NULL,
	"score_pushed_at" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game_score_details" ADD CONSTRAINT "game_score_details_universe_id_games_universe_id_fk" FOREIGN KEY ("universe_id") REFERENCES "public"."games"("universe_id") ON DELETE cascade ON UPDATE no action;