ALTER TABLE "certificates" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "certificates" CASCADE;--> statement-breakpoint
CREATE INDEX "evaluations_judge_idx" ON "evaluations" USING btree ("judge_user_id");--> statement-breakpoint
CREATE INDEX "submissions_round_id_idx" ON "submissions" USING btree ("round_id");--> statement-breakpoint
DROP TYPE "public"."certificate_category";