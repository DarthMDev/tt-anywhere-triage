import { z } from "zod";
import { IssueSummarySchema } from "./schemas.js";

export const ReportIngestedEventSchema = z.object({
  type: z.literal("REPORT_INGESTED"),
  timestamp: z.string(),
  payload: z.object({
    issue: IssueSummarySchema,
    reportId: z.string().uuid(),
    isNewIssue: z.boolean(),
  }),
});

export const IssueUpdatedEventSchema = z.object({
  type: z.literal("ISSUE_UPDATED"),
  timestamp: z.string(),
  payload: z.object({
    issue: IssueSummarySchema,
  }),
});

export const RegressionDetectedEventSchema = z.object({
  type: z.literal("REGRESSION_DETECTED"),
  timestamp: z.string(),
  payload: z.object({
    issue: IssueSummarySchema,
    reportId: z.string().uuid(),
    previousFixedVersion: z.string().nullable(),
    regressedVersion: z.string(),
  }),
});

export const WsEventSchema = z.discriminatedUnion("type", [
  ReportIngestedEventSchema,
  IssueUpdatedEventSchema,
  RegressionDetectedEventSchema,
]);

export type WsEvent = z.infer<typeof WsEventSchema>;
