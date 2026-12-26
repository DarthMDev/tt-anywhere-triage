import { z } from "zod";
import {
  ClientPlatformSchema,
  IssueSeveritySchema,
  IssueStatusSchema,
} from "./enums.js";

export const ParsedFrameSchema = z.object({
  file: z.string(),
  line: z.number().int().nonnegative().nullable(),
  func: z.string(),
  code: z.string().nullable(),
  is_game_code: z.boolean(),
});
export type ParsedFrame = z.infer<typeof ParsedFrameSchema>;

export const PlatformCountsSchema = z.object({
  ios_safari: z.number().int().nonnegative(),
  android_webview: z.number().int().nonnegative(),
  desktop_electron: z.number().int().nonnegative(),
  web_browser: z.number().int().nonnegative(),
  unknown: z.number().int().nonnegative(),
});
export type PlatformCounts = z.infer<typeof PlatformCountsSchema>;

export const IngestReportRequestSchema = z.object({
  rawTraceback: z.string().min(1, "rawTraceback is required").max(500_000),
  consoleLogTail: z.string().max(500_000).nullable().optional(),
  clientVersion: z.string().min(1).max(128).default("unknown"),
  platform: ClientPlatformSchema.optional(),
  osInfo: z.string().max(256).optional(),
  browserInfo: z.string().max(256).optional(),
  viewport: z.string().max(64).optional(),
  districtOrZone: z.string().max(128).nullable().optional(),
  reporterTag: z.string().max(128).nullable().optional(),
});
export type IngestReportRequest = z.infer<typeof IngestReportRequestSchema>;

export const IngestRawLogRequestSchema = z.object({
  rawLog: z.string().min(1, "rawLog is required").max(1_000_000),
  clientVersion: z.string().max(128).optional(),
  platform: ClientPlatformSchema.optional(),
  osInfo: z.string().max(256).optional(),
  browserInfo: z.string().max(256).optional(),
  viewport: z.string().max(64).optional(),
  districtOrZone: z.string().max(128).nullable().optional(),
  reporterTag: z.string().max(128).nullable().optional(),
});
export type IngestRawLogRequest = z.infer<typeof IngestRawLogRequestSchema>;

export const DetectedMetadataSchema = z.object({
  clientVersion: z.string().nullable(),
  platform: ClientPlatformSchema.nullable(),
  osInfo: z.string().nullable(),
  browserInfo: z.string().nullable(),
  viewport: z.string().nullable(),
  districtOrZone: z.string().nullable(),
});
export type DetectedMetadata = z.infer<typeof DetectedMetadataSchema>;

export const PreviewLogResponseSchema = z.object({
  exceptionType: z.string(),
  title: z.string(),
  culpritFrame: z.string(),
  fingerprint: z.string(),
  severity: IssueSeveritySchema,
  parsedFrames: z.array(ParsedFrameSchema),
  rawTraceback: z.string(),
  consoleLogTail: z.string().nullable(),
  detectedMetadata: DetectedMetadataSchema,
});
export type PreviewLogResponse = z.infer<typeof PreviewLogResponseSchema>;

export const IssueListQuerySchema = z.object({
  status: IssueStatusSchema.optional(),
  platform: ClientPlatformSchema.optional(),
  clientVersion: z.string().max(128).optional(),
  regressionOnly: z
    .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1"),
  q: z.string().max(256).optional(),
  sort: z.enum(["last_seen_at", "occurrence_count"]).default("last_seen_at"),
  order: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type IssueListQuery = z.infer<typeof IssueListQuerySchema>;

const LinkedPrUrlSchema = z
  .string()
  .trim()
  .max(512)
  .refine(
    (val) => {
      if (val === "") return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "linkedPrUrl must be a valid http(s) URL" },
  )
  .transform((val) => (val === "" ? null : val))
  .nullable();

export const UpdateIssueSchema = z
  .object({
    status: IssueStatusSchema.optional(),
    severity: IssueSeveritySchema.optional(),
    linkedPrUrl: LinkedPrUrlSchema.optional(),
    triageNotes: z.string().max(10_000).nullable().optional(),
  })
  .refine(
    (obj) =>
      obj.status !== undefined ||
      obj.severity !== undefined ||
      obj.linkedPrUrl !== undefined ||
      obj.triageNotes !== undefined,
    { message: "At least one field must be provided" },
  );
export type UpdateIssueRequest = z.infer<typeof UpdateIssueSchema>;

export const IssueSummarySchema = z.object({
  id: z.string().uuid(),
  fingerprint: z.string(),
  title: z.string(),
  exceptionType: z.string(),
  culpritFrame: z.string(),
  status: IssueStatusSchema,
  severity: IssueSeveritySchema,
  isRegression: z.boolean(),
  lastFixedVersion: z.string().nullable(),
  occurrenceCount: z.number().int().nonnegative(),
  firstSeenAt: z.string(),
  lastSeenAt: z.string(),
  linkedPrUrl: z.string().nullable(),
  triageNotes: z.string().nullable(),
  platformCounts: PlatformCountsSchema,
  latestClientVersion: z.string().nullable(),
});
export type IssueSummary = z.infer<typeof IssueSummarySchema>;

export const IssueListResponseSchema = z.object({
  items: z.array(IssueSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
});
export type IssueListResponse = z.infer<typeof IssueListResponseSchema>;

export const CrashReportItemSchema = z.object({
  id: z.string().uuid(),
  issueId: z.string().uuid(),
  rawTraceback: z.string(),
  parsedFrames: z.array(ParsedFrameSchema),
  consoleLogTail: z.string().nullable(),
  clientVersion: z.string(),
  platform: ClientPlatformSchema,
  osInfo: z.string(),
  browserInfo: z.string(),
  viewport: z.string(),
  districtOrZone: z.string().nullable(),
  reporterTag: z.string().nullable(),
  createdAt: z.string(),
});
export type CrashReportItem = z.infer<typeof CrashReportItemSchema>;

export const EnvironmentMatrixRowSchema = z.object({
  platform: ClientPlatformSchema,
  osInfo: z.string(),
  browserInfo: z.string(),
  viewport: z.string(),
  clientVersion: z.string(),
  districtOrZone: z.string().nullable(),
  count: z.number().int().nonnegative(),
  lastSeenAt: z.string(),
});
export type EnvironmentMatrixRow = z.infer<typeof EnvironmentMatrixRowSchema>;

export const IssueDetailResponseSchema = z.object({
  issue: IssueSummarySchema,
  reports: z.array(CrashReportItemSchema),
  environments: z.array(EnvironmentMatrixRowSchema),
});
export type IssueDetailResponse = z.infer<typeof IssueDetailResponseSchema>;

export const StatsResponseSchema = z.object({
  openIssuesCount: z.number().int().nonnegative(),
  openCriticalCount: z.number().int().nonnegative(),
  reports24h: z.number().int().nonnegative(),
  regressionsCount: z.number().int().nonnegative(),
  topPlatform: z
    .object({
      platform: ClientPlatformSchema,
      count: z.number().int().nonnegative(),
    })
    .nullable(),
  clientVersions: z.array(z.string()),
});
export type StatsResponse = z.infer<typeof StatsResponseSchema>;

export const IngestResponseSchema = z.object({
  issue: IssueSummarySchema,
  reportId: z.string().uuid(),
  isNewIssue: z.boolean(),
  isRegression: z.boolean(),
});
export type IngestResponse = z.infer<typeof IngestResponseSchema>;
