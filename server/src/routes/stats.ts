import type { FastifyInstance } from "fastify";
import { desc, eq, gte, sql } from "drizzle-orm";
import type { StatsResponse } from "@tt-triage/shared";
import type { Database } from "../db/index.js";
import { crashReports, issues } from "../db/schema.js";

export function registerStatsRoutes(app: FastifyInstance, db: Database): void {
  app.get("/api/stats", async (_req, reply) => {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      [issueCounts],
      [reports24hRow],
      topPlatformRows,
      versionRows,
    ] = await Promise.all([
      db
        .select({
          openIssuesCount: sql<number>`count(*) filter (where ${issues.status} in ('open', 'investigating'))::int`,
          openCriticalCount: sql<number>`count(*) filter (where ${issues.status} in ('open', 'investigating') and ${issues.severity} = 'critical')::int`,
          regressionsCount: sql<number>`count(*) filter (where ${issues.isRegression} = true)::int`,
        })
        .from(issues),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(crashReports)
        .where(gte(crashReports.createdAt, since24h)),
      db
        .select({
          platform: crashReports.platform,
          count: sql<number>`count(*)::int`,
        })
        .from(crashReports)
        .innerJoin(issues, eq(crashReports.issueId, issues.id))
        .where(sql`${issues.status} in ('open', 'investigating')`)
        .groupBy(crashReports.platform)
        .orderBy(desc(sql`count(*)`))
        .limit(1),
      db
        .select({
          clientVersion: crashReports.clientVersion,
          latest: sql<Date>`max(${crashReports.createdAt})`,
        })
        .from(crashReports)
        .groupBy(crashReports.clientVersion)
        .orderBy(desc(sql`max(${crashReports.createdAt})`))
        .limit(20),
    ]);

    const response: StatsResponse = {
      openIssuesCount: issueCounts?.openIssuesCount ?? 0,
      openCriticalCount: issueCounts?.openCriticalCount ?? 0,
      reports24h: reports24hRow?.count ?? 0,
      regressionsCount: issueCounts?.regressionsCount ?? 0,
      topPlatform: topPlatformRows[0]
        ? { platform: topPlatformRows[0].platform, count: topPlatformRows[0].count }
        : null,
      clientVersions: versionRows.map((v) => v.clientVersion),
    };

    return reply.send(response);
  });
}
