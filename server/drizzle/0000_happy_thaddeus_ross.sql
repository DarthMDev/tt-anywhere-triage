CREATE TYPE "public"."client_platform" AS ENUM('ios_safari', 'android_webview', 'desktop_electron', 'web_browser', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."issue_severity" AS ENUM('critical', 'high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."issue_status" AS ENUM('open', 'investigating', 'fixed', 'ignored');--> statement-breakpoint
CREATE TABLE "crash_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"raw_traceback" text NOT NULL,
	"parsed_frames" jsonb NOT NULL,
	"console_log_tail" text,
	"client_version" varchar(128) NOT NULL,
	"platform" "client_platform" DEFAULT 'unknown' NOT NULL,
	"os_info" varchar(256) DEFAULT 'Unknown' NOT NULL,
	"browser_info" varchar(256) DEFAULT 'Unknown' NOT NULL,
	"viewport" varchar(64) DEFAULT 'unknown' NOT NULL,
	"district_or_zone" varchar(128),
	"reporter_tag" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fingerprint" varchar(64) NOT NULL,
	"title" varchar(512) NOT NULL,
	"exception_type" varchar(128) NOT NULL,
	"culprit_frame" varchar(512) NOT NULL,
	"status" "issue_status" DEFAULT 'open' NOT NULL,
	"severity" "issue_severity" DEFAULT 'medium' NOT NULL,
	"is_regression" boolean DEFAULT false NOT NULL,
	"last_fixed_version" varchar(128),
	"occurrence_count" integer DEFAULT 1 NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"linked_pr_url" varchar(512),
	"triage_notes" text
);
--> statement-breakpoint
ALTER TABLE "crash_reports" ADD CONSTRAINT "crash_reports_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crash_reports_issue_idx" ON "crash_reports" USING btree ("issue_id");--> statement-breakpoint
CREATE INDEX "crash_reports_created_idx" ON "crash_reports" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "crash_reports_platform_idx" ON "crash_reports" USING btree ("platform");--> statement-breakpoint
CREATE INDEX "crash_reports_version_idx" ON "crash_reports" USING btree ("client_version");--> statement-breakpoint
CREATE UNIQUE INDEX "issues_fingerprint_uidx" ON "issues" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "issues_status_idx" ON "issues" USING btree ("status");--> statement-breakpoint
CREATE INDEX "issues_last_seen_idx" ON "issues" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "issues_occurrence_idx" ON "issues" USING btree ("occurrence_count");