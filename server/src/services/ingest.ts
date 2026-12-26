import { eq, sql } from "drizzle-orm";
import type { ClientPlatform, IngestResponse } from "@tt-triage/shared";
import type { Database } from "../db/index.js";
import { crashReports, issues } from "../db/schema.js";
import { analyzeCrashInput, inferPlatformFromText } from "./fingerprint.js";
import { fetchIssueSummaryById } from "./queries.js";
import type { WsHub } from "./wsHub.js";

export interface IngestInput {
  rawTraceback: string;
  consoleLogTail?: string | null;
  clientVersion?: string;
  platform?: ClientPlatform;
  osInfo?: string;
  browserInfo?: string;
  viewport?: string;
  districtOrZone?: string | null;
  reporterTag?: string | null;
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;

function parseSemver(version: string): [number, number, number] | null {
  const m = version.trim().match(SEMVER_RE);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isRegressionVersion(
  incomingVersion: string,
  lastFixedVersion: string | null,
): boolean {
  const incoming = incomingVersion.trim();
  if (!incoming || incoming === "unknown") return false;
  if (!lastFixedVersion) return true;

  const fixed = lastFixedVersion.trim();
  if (incoming === fixed) return false;

  const incSem = parseSemver(incoming);
  const fixSem = parseSemver(fixed);
  if (incSem && fixSem) {
    for (let i = 0; i < 3; i++) {
      if (incSem[i] !== fixSem[i]) {
        return incSem[i] > fixSem[i];
      }
    }
    // Same major.minor.patch with a different build SHA/suffix counts as a newer build.
    return incoming !== fixed;
  }

  return incoming !== fixed;
}

export async function ingestCrashReport(
  db: Database,
  wsHub: WsHub,
  input: IngestInput,
): Promise<IngestResponse> {
  const analysis = analyzeCrashInput(input.rawTraceback, input.consoleLogTail);

  const clientVersion =
    input.clientVersion?.trim() ||
    analysis.detectedMetadata.clientVersion ||
    "unknown";

  const osInfo =
    input.osInfo?.trim() || analysis.detectedMetadata.osInfo || "Unknown";

  const browserInfo =
    input.browserInfo?.trim() || analysis.detectedMetadata.browserInfo || "Unknown";

  const platform: ClientPlatform =
    input.platform ??
    analysis.detectedMetadata.platform ??
    inferPlatformFromText(`${osInfo} ${browserInfo}`) ??
    "unknown";

  const viewport =
    input.viewport?.trim() || analysis.detectedMetadata.viewport || "unknown";

  const districtOrZone =
    input.districtOrZone !== undefined
      ? input.districtOrZone?.trim() || null
      : analysis.detectedMetadata.districtOrZone;

  const reporterTag = input.reporterTag?.trim() || null;

  const now = new Date();

  const txResult = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(issues)
      .values({
        fingerprint: analysis.fingerprint,
        title: analysis.title,
        exceptionType: analysis.exceptionType,
        culpritFrame: analysis.culpritFrame,
        status: "open",
        severity: analysis.severity,
        isRegression: false,
        occurrenceCount: 1,
        firstSeenAt: now,
        lastSeenAt: now,
      })
      .onConflictDoNothing({ target: issues.fingerprint })
      .returning();

    let issueId: string;
    let isNewIssue = false;
    let isRegression = false;
    let previousFixedVersion: string | null = null;

    if (inserted.length > 0) {
      issueId = inserted[0].id;
      isNewIssue = true;
    } else {
      const lockRes = await tx.execute(
        sql`SELECT id, status, is_regression, last_fixed_version FROM issues WHERE fingerprint = ${analysis.fingerprint} FOR UPDATE`,
      );
      const existing = lockRes.rows[0] as
        | {
            id: string;
            status: string;
            is_regression: boolean;
            last_fixed_version: string | null;
          }
        | undefined;

      if (!existing) {
        throw new Error(`Failed to load issue for fingerprint ${analysis.fingerprint}`);
      }

      issueId = existing.id;
      previousFixedVersion = existing.last_fixed_version;

      if (
        existing.status === "fixed" &&
        isRegressionVersion(clientVersion, existing.last_fixed_version)
      ) {
        isRegression = true;
        await tx
          .update(issues)
          .set({
            status: "open",
            isRegression: true,
            occurrenceCount: sql`${issues.occurrenceCount} + 1`,
            lastSeenAt: now,
          })
          .where(eq(issues.id, issueId));
      } else {
        await tx
          .update(issues)
          .set({
            occurrenceCount: sql`${issues.occurrenceCount} + 1`,
            lastSeenAt: now,
          })
          .where(eq(issues.id, issueId));
      }
    }

    const [report] = await tx
      .insert(crashReports)
      .values({
        issueId,
        rawTraceback: analysis.rawTraceback,
        parsedFrames: analysis.parsedFrames,
        consoleLogTail: analysis.consoleLogTail,
        clientVersion,
        platform,
        osInfo,
        browserInfo,
        viewport,
        districtOrZone,
        reporterTag,
        createdAt: now,
      })
      .returning({ id: crashReports.id });

    return { issueId, reportId: report.id, isNewIssue, isRegression, previousFixedVersion };
  });

  const issue = await fetchIssueSummaryById(db, txResult.issueId);
  if (!issue) {
    throw new Error(`Issue ${txResult.issueId} missing after ingestion`);
  }

  const timestamp = new Date().toISOString();
  if (txResult.isRegression) {
    wsHub.broadcast({
      type: "REGRESSION_DETECTED",
      timestamp,
      payload: {
        issue,
        reportId: txResult.reportId,
        previousFixedVersion: txResult.previousFixedVersion,
        regressedVersion: clientVersion,
      },
    });
  } else {
    wsHub.broadcast({
      type: "REPORT_INGESTED",
      timestamp,
      payload: {
        issue,
        reportId: txResult.reportId,
        isNewIssue: txResult.isNewIssue,
      },
    });
  }

  return {
    issue,
    reportId: txResult.reportId,
    isNewIssue: txResult.isNewIssue,
    isRegression: txResult.isRegression,
  };
}
