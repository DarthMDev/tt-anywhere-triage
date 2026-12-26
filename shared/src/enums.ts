import { z } from "zod";

export const ISSUE_STATUSES = ["open", "investigating", "fixed", "ignored"] as const;
export const IssueStatusSchema = z.enum(ISSUE_STATUSES);
export type IssueStatus = z.infer<typeof IssueStatusSchema>;

export const ISSUE_SEVERITIES = ["critical", "high", "medium", "low"] as const;
export const IssueSeveritySchema = z.enum(ISSUE_SEVERITIES);
export type IssueSeverity = z.infer<typeof IssueSeveritySchema>;

export const CLIENT_PLATFORMS = [
  "ios_safari",
  "android_webview",
  "desktop_electron",
  "web_browser",
  "unknown",
] as const;
export const ClientPlatformSchema = z.enum(CLIENT_PLATFORMS);
export type ClientPlatform = z.infer<typeof ClientPlatformSchema>;
