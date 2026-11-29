CREATE TYPE "public"."addon_category" AS ENUM('FOOD', 'BOARDING', 'MERCH', 'HARDWARE');--> statement-breakpoint
CREATE TYPE "public"."addon_scope" AS ENUM('PER_MEMBER', 'PER_TEAM');--> statement-breakpoint
CREATE TYPE "public"."certificate_category" AS ENUM('PARTICIPATION', 'FINALIST', 'WINNER', 'MENTOR', 'JUDGE');--> statement-breakpoint
CREATE TYPE "public"."dietary_pref" AS ENUM('VEG', 'NON_VEG', 'JAIN');--> statement-breakpoint
CREATE TYPE "public"."entitlement_type" AS ENUM('GATE_CHECKIN', 'BREAKFAST', 'LUNCH', 'DINNER', 'MIDNIGHT_SNACK', 'BOARDING', 'MERCH');--> statement-breakpoint
CREATE TYPE "public"."order_item_type" AS ENUM('BASE_REGISTRATION', 'ADDON');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('CREATED', 'PAID', 'FAILED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('UNPAID', 'PARTIAL', 'PAID');--> statement-breakpoint
CREATE TYPE "public"."pricing_mode" AS ENUM('PER_TEAM', 'PER_MEMBER');--> statement-breakpoint
CREATE TYPE "public"."stage_status" AS ENUM('REGISTERED', 'CHECKED_IN', 'ROUND_1_PASSED', 'ROUND_2_PASSED', 'FINALIST', 'WINNER', 'ELIMINATED');--> statement-breakpoint
CREATE TABLE "addons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"track_id" uuid,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"category" "addon_category" NOT NULL,
	"scope" "addon_scope" NOT NULL,
	"price_paise" integer NOT NULL,
	"max_quantity" integer DEFAULT 1 NOT NULL,
	"stock_remaining" integer,
	"entitlement_type" "entitlement_type",
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "addons_slug_unique" UNIQUE("slug"),
	CONSTRAINT "addons_price_nonnegative" CHECK ("addons"."price_paise" >= 0),
	CONSTRAINT "addons_max_quantity" CHECK ("addons"."max_quantity" >= 1),
	CONSTRAINT "addons_stock_nonnegative" CHECK ("addons"."stock_remaining" is null or "addons"."stock_remaining" >= 0)
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cert_code" text NOT NULL,
	"user_id" text,
	"team_id" uuid,
	"recipient_name" text NOT NULL,
	"category" "certificate_category" NOT NULL,
	"award_title" text,
	"pdf_key" text,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "certificates_cert_code_unique" UNIQUE("cert_code")
);
--> statement-breakpoint
CREATE TABLE "entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_member_id" uuid NOT NULL,
	"order_id" uuid,
	"qr_token_hash" text,
	"entitlement_type" "entitlement_type" NOT NULL,
	"redeemed_at" timestamp with time zone,
	"redeemed_by_volunteer_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entitlements_member_type_unique" UNIQUE("team_member_id","entitlement_type"),
	CONSTRAINT "entitlements_redeemed_consistent" CHECK ("entitlements"."redeemed_by_volunteer_id" is null or "entitlements"."redeemed_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"judge_user_id" text NOT NULL,
	"scores_json" jsonb NOT NULL,
	"weighted_total" integer NOT NULL,
	"normalised_score" integer,
	"private_feedback" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluations_round_team_judge_unique" UNIQUE("round_id","team_id","judge_user_id")
);
--> statement-breakpoint
CREATE TABLE "event_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"tagline" text,
	"venue" text NOT NULL,
	"registration_opens_at" timestamp with time zone NOT NULL,
	"registration_closes_at" timestamp with time zone NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_settings_singleton" CHECK ("event_settings"."id" = 1),
	CONSTRAINT "event_settings_registration_window" CHECK ("event_settings"."registration_closes_at" > "event_settings"."registration_opens_at"),
	CONSTRAINT "event_settings_event_window" CHECK ("event_settings"."ends_at" > "event_settings"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"item_type" "order_item_type" NOT NULL,
	"addon_id" uuid,
	"team_member_id" uuid,
	"description" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_paise" integer NOT NULL,
	"line_total_paise" integer NOT NULL,
	CONSTRAINT "order_items_quantity" CHECK ("order_items"."quantity" >= 1),
	CONSTRAINT "order_items_line_total" CHECK ("order_items"."line_total_paise" = "order_items"."quantity" * "order_items"."unit_price_paise"),
	CONSTRAINT "order_items_addon_matches_type" CHECK (("order_items"."item_type" = 'ADDON') = ("order_items"."addon_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"payer_user_id" text NOT NULL,
	"razorpay_order_id" text,
	"razorpay_payment_id" text,
	"subtotal_paise" integer NOT NULL,
	"gst_paise" integer NOT NULL,
	"total_paise" integer NOT NULL,
	"status" "order_status" DEFAULT 'CREATED' NOT NULL,
	"invoice_number" text,
	"invoice_pdf_key" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_razorpay_order_id_unique" UNIQUE("razorpay_order_id"),
	CONSTRAINT "orders_razorpay_payment_id_unique" UNIQUE("razorpay_payment_id"),
	CONSTRAINT "orders_invoice_number_unique" UNIQUE("invoice_number"),
	CONSTRAINT "orders_amounts_nonnegative" CHECK ("orders"."subtotal_paise" >= 0 and "orders"."gst_paise" >= 0),
	CONSTRAINT "orders_total_matches" CHECK ("orders"."total_paise" = "orders"."subtotal_paise" + "orders"."gst_paise"),
	CONSTRAINT "orders_paid_has_payment" CHECK ("orders"."status" <> 'PAID' or ("orders"."razorpay_payment_id" is not null and "orders"."paid_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "problem_statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"track_id" uuid NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"domain" text NOT NULL,
	"difficulty" text,
	"sponsor" text,
	"description_markdown" text DEFAULT '' NOT NULL,
	"attachment_pdf_key" text,
	"max_teams" integer,
	"locked_count" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "problem_statements_code_unique" UNIQUE("code"),
	CONSTRAINT "problem_statements_max_teams" CHECK ("problem_statements"."max_teams" is null or "problem_statements"."max_teams" >= 1),
	CONSTRAINT "problem_statements_cap" CHECK ("problem_statements"."locked_count" >= 0 and ("problem_statements"."max_teams" is null or "problem_statements"."locked_count" <= "problem_statements"."max_teams"))
);
--> statement-breakpoint
CREATE TABLE "rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"track_id" uuid NOT NULL,
	"order_index" integer NOT NULL,
	"name" text NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"is_blind_judging" boolean DEFAULT true NOT NULL,
	"rubric_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rounds_track_order_unique" UNIQUE("track_id","order_index"),
	CONSTRAINT "rounds_window" CHECK ("rounds"."closes_at" > "rounds"."opens_at")
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"repo_url" text,
	"verified_commit_sha" text,
	"verified_commit_at" timestamp with time zone,
	"deck_pdf_key" text,
	"video_key" text,
	"code_zip_key" text,
	"live_demo_url" text,
	"notes" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_team_round_unique" UNIQUE("team_id","round_id")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"user_id" text,
	"is_leader" boolean DEFAULT false NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"institution" text,
	"dietary_pref" "dietary_pref",
	"tshirt_size" text,
	"github_username" text,
	"payment_status" "payment_status" DEFAULT 'UNPAID' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_code" text NOT NULL,
	"name" text NOT NULL,
	"track_id" uuid NOT NULL,
	"leader_id" text NOT NULL,
	"invite_code" text NOT NULL,
	"problem_statement_id" uuid,
	"abstract_text" text,
	"abstract_locked_at" timestamp with time zone,
	"payment_status" "payment_status" DEFAULT 'UNPAID' NOT NULL,
	"stage_status" "stage_status" DEFAULT 'REGISTERED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_team_code_unique" UNIQUE("team_code"),
	CONSTRAINT "teams_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"pricing_mode" "pricing_mode" NOT NULL,
	"base_price_paise" integer NOT NULL,
	"gst_percent" integer DEFAULT 0 NOT NULL,
	"min_team_size" integer DEFAULT 1 NOT NULL,
	"max_team_size" integer DEFAULT 4 NOT NULL,
	"allow_split_payment" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracks_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tracks_price_nonnegative" CHECK ("tracks"."base_price_paise" >= 0),
	CONSTRAINT "tracks_gst_range" CHECK ("tracks"."gst_percent" between 0 and 28),
	CONSTRAINT "tracks_team_size" CHECK ("tracks"."min_team_size" >= 1 and "tracks"."max_team_size" >= "tracks"."min_team_size")
);
--> statement-breakpoint
ALTER TABLE "addons" ADD CONSTRAINT "addons_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_team_member_id_team_members_id_fk" FOREIGN KEY ("team_member_id") REFERENCES "public"."team_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_redeemed_by_volunteer_id_user_id_fk" FOREIGN KEY ("redeemed_by_volunteer_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_judge_user_id_user_id_fk" FOREIGN KEY ("judge_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_addon_id_addons_id_fk" FOREIGN KEY ("addon_id") REFERENCES "public"."addons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_team_member_id_team_members_id_fk" FOREIGN KEY ("team_member_id") REFERENCES "public"."team_members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_payer_user_id_user_id_fk" FOREIGN KEY ("payer_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problem_statements" ADD CONSTRAINT "problem_statements_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_leader_id_user_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_problem_statement_id_problem_statements_id_fk" FOREIGN KEY ("problem_statement_id") REFERENCES "public"."problem_statements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "addons_track_id_idx" ON "addons" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "certificates_user_id_idx" ON "certificates" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "entitlements_qr_token_hash_idx" ON "entitlements" USING btree ("qr_token_hash");--> statement-breakpoint
CREATE INDEX "evaluations_round_team_idx" ON "evaluations" USING btree ("round_id","team_id");--> statement-breakpoint
CREATE INDEX "order_items_order_id_idx" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orders_team_id_idx" ON "orders" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "problem_statements_track_id_idx" ON "problem_statements" USING btree ("track_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_user_id_unique" ON "team_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_email_unique" ON "team_members" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_one_leader" ON "team_members" USING btree ("team_id") WHERE "team_members"."is_leader";--> statement-breakpoint
CREATE INDEX "team_members_team_id_idx" ON "team_members" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "teams_track_id_idx" ON "teams" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "teams_leader_id_idx" ON "teams" USING btree ("leader_id");--> statement-breakpoint
CREATE INDEX "teams_problem_statement_id_idx" ON "teams" USING btree ("problem_statement_id");