import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  CLIENT_PLATFORMS,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  type ParsedFrame,
} from "@tt-triage/shared";

export const issueStatusEnum = pgEnum("issue_status", ISSUE_STATUSES);
export const issueSeverityEnum = pgEnum("issue_severity", ISSUE_SEVERITIES);
export const clientPlatformEnum = pgEnum("client_platform", CLIENT_PLATFORMS);

export const issues = pgTable(
  "issues",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fingerprint: varchar("fingerprint", { length: 64 }).notNull(),
    title: varchar("title", { length: 512 }).notNull(),
    exceptionType: varchar("exception_type", { length: 128 }).notNull(),
    culpritFrame: varchar("culprit_frame", { length: 512 }).notNull(),
    status: issueStatusEnum("status").notNull().default("open"),
    severity: issueSeverityEnum("severity").notNull().default("medium"),
    isRegression: boolean("is_regression").notNull().default(false),
    lastFixedVersion: varchar("last_fixed_version", { length: 128 }),
    occurrenceCount: integer("occurrence_count").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    linkedPrUrl: varchar("linked_pr_url", { length: 512 }),
    triageNotes: text("triage_notes"),
  },
  (table) => [
    uniqueIndex("issues_fingerprint_uidx").on(table.fingerprint),
    index("issues_status_idx").on(table.status),
    index("issues_last_seen_idx").on(table.lastSeenAt),
    index("issues_occurrence_idx").on(table.occurrenceCount),
  ],
);

export const crashReports = pgTable(
  "crash_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    rawTraceback: text("raw_traceback").notNull(),
    parsedFrames: jsonb("parsed_frames").$type<ParsedFrame[]>().notNull(),
    consoleLogTail: text("console_log_tail"),
    clientVersion: varchar("client_version", { length: 128 }).notNull(),
    platform: clientPlatformEnum("platform").notNull().default("unknown"),
    osInfo: varchar("os_info", { length: 256 }).notNull().default("Unknown"),
    browserInfo: varchar("browser_info", { length: 256 }).notNull().default("Unknown"),
    viewport: varchar("viewport", { length: 64 }).notNull().default("unknown"),
    districtOrZone: varchar("district_or_zone", { length: 128 }),
    reporterTag: varchar("reporter_tag", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("crash_reports_issue_idx").on(table.issueId),
    index("crash_reports_created_idx").on(table.createdAt),
    index("crash_reports_platform_idx").on(table.platform),
    index("crash_reports_version_idx").on(table.clientVersion),
  ],
);

export type IssueRow = typeof issues.$inferSelect;
export type CrashReportRow = typeof crashReports.$inferSelect;
