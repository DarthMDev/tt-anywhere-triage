import { desc, eq, inArray, sql } from "drizzle-orm";
import type {
  ClientPlatform,
  CrashReportItem,
  EnvironmentMatrixRow,
  IssueSummary,
  PlatformCounts,
} from "@tt-triage/shared";
import type { Database } from "../db/index.js";
import { crashReports, issues, type IssueRow } from "../db/schema.js";

export function emptyPlatformCounts(): PlatformCounts {
  return {
    ios_safari: 0,
    android_webview: 0,
    desktop_electron: 0,
    web_browser: 0,
    unknown: 0,
  };
}

export async function fetchIssueSummaries(
  db: Database,
  rows: IssueRow[],
): Promise<IssueSummary[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const platformAgg = await db
    .select({
      issueId: crashReports.issueId,
      platform: crashReports.platform,
      count: sql<number>`count(*)::int`,
    })
    .from(crashReports)
    .where(inArray(crashReports.issueId, ids))
    .groupBy(crashReports.issueId, crashReports.platform);

  const latestVersions = await db
    .selectDistinctOn([crashReports.issueId], {
      issueId: crashReports.issueId,
      clientVersion: crashReports.clientVersion,
    })
    .from(crashReports)
    .where(inArray(crashReports.issueId, ids))
    .orderBy(crashReports.issueId, desc(crashReports.createdAt));

  const countsMap = new Map<string, PlatformCounts>();
  for (const row of platformAgg) {
    let counts = countsMap.get(row.issueId);
    if (!counts) {
      counts = emptyPlatformCounts();
      countsMap.set(row.issueId, counts);
    }
    counts[row.platform as ClientPlatform] = row.count;
  }

  const versionMap = new Map<string, string>();
  for (const row of latestVersions) {
    versionMap.set(row.issueId, row.clientVersion);
  }

  return rows.map((row) => ({
    id: row.id,
    fingerprint: row.fingerprint,
    title: row.title,
    exceptionType: row.exceptionType,
    culpritFrame: row.culpritFrame,
    status: row.status,
    severity: row.severity,
    isRegression: row.isRegression,
    lastFixedVersion: row.lastFixedVersion,
    occurrenceCount: row.occurrenceCount,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    linkedPrUrl: row.linkedPrUrl,
    triageNotes: row.triageNotes,
    platformCounts: countsMap.get(row.id) ?? emptyPlatformCounts(),
    latestClientVersion: versionMap.get(row.id) ?? null,
  }));
}

export async function fetchIssueSummaryById(
  db: Database,
  issueId: string,
): Promise<IssueSummary | null> {
  const [row] = await db.select().from(issues).where(eq(issues.id, issueId)).limit(1);
  if (!row) return null;
  const [summary] = await fetchIssueSummaries(db, [row]);
  return summary ?? null;
}

export async function fetchIssueReports(
  db: Database,
  issueId: string,
  limit = 50,
): Promise<CrashReportItem[]> {
  const rows = await db
    .select()
    .from(crashReports)
    .where(eq(crashReports.issueId, issueId))
    .orderBy(desc(crashReports.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    issueId: r.issueId,
    rawTraceback: r.rawTraceback,
    parsedFrames: r.parsedFrames,
    consoleLogTail: r.consoleLogTail,
    clientVersion: r.clientVersion,
    platform: r.platform,
    osInfo: r.osInfo,
    browserInfo: r.browserInfo,
    viewport: r.viewport,
    districtOrZone: r.districtOrZone,
    reporterTag: r.reporterTag,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function fetchEnvironmentMatrix(
  db: Database,
  issueId: string,
): Promise<EnvironmentMatrixRow[]> {
  const rows = await db
    .select({
      platform: crashReports.platform,
      osInfo: crashReports.osInfo,
      browserInfo: crashReports.browserInfo,
      viewport: crashReports.viewport,
      clientVersion: crashReports.clientVersion,
      districtOrZone: crashReports.districtOrZone,
      count: sql<number>`count(*)::int`,
      lastSeenAt: sql<Date | string>`max(${crashReports.createdAt})`,
    })
    .from(crashReports)
    .where(eq(crashReports.issueId, issueId))
    .groupBy(
      crashReports.platform,
      crashReports.osInfo,
      crashReports.browserInfo,
      crashReports.viewport,
      crashReports.clientVersion,
      crashReports.districtOrZone,
    )
    .orderBy(desc(sql`count(*)`), desc(sql`max(${crashReports.createdAt})`))
    .limit(40);

  return rows.map((r) => ({
    platform: r.platform,
    osInfo: r.osInfo,
    browserInfo: r.browserInfo,
    viewport: r.viewport,
    clientVersion: r.clientVersion,
    districtOrZone: r.districtOrZone,
    count: r.count,
    lastSeenAt:
      r.lastSeenAt instanceof Date
        ? r.lastSeenAt.toISOString()
        : new Date(r.lastSeenAt).toISOString(),
  }));
}
