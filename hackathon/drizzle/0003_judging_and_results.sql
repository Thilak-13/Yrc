CREATE TYPE "public"."repo_check_status" AS ENUM('FOUND', 'VERIFIED', 'LATE_COMMITS', 'NOT_FOUND', 'UNREACHABLE');--> statement-breakpoint
CREATE TABLE "awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"title" text NOT NULL,
	"rank" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "awards_team_title_unique" UNIQUE("team_id","title"),
	CONSTRAINT "awards_rank_positive" CHECK ("awards"."rank" > 0)
);
--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "team_member_id" uuid;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "results_published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rounds" ADD COLUMN "shortlisted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "deck_url" text;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "video_url" text;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "submitted_by_user_id" text;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "repo_check_status" "repo_check_status";--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "repo_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "showcase_consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_team_member_id_team_members_id_fk" FOREIGN KEY ("team_member_id") REFERENCES "public"."team_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_submitted_by_user_id_user_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_member_unique" ON "certificates" USING btree ("team_member_id","category",coalesce(award_title, '')) WHERE team_member_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_staff_unique" ON "certificates" USING btree ("user_id","category") WHERE team_member_id is null and user_id is not null;