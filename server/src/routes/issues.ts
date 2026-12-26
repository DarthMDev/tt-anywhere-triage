import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { IssueListQuerySchema, UpdateIssueSchema } from "@tt-triage/shared";
import type { Database } from "../db/index.js";
import { crashReports, issues } from "../db/schema.js";
import {
  fetchEnvironmentMatrix,
  fetchIssueReports,
  fetchIssueSummaries,
  fetchIssueSummaryById,
} from "../services/queries.js";
import type { WsHub } from "../services/wsHub.js";

const IdParamSchema = z.object({ id: z.string().uuid() });

export function registerIssueRoutes(
  app: FastifyInstance,
  db: Database,
  wsHub: WsHub,
): void {
  app.get("/api/issues", async (req, reply) => {
    const parsed = IssueListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid query parameters",
        details: parsed.error.flatten(),
      });
    }

    const { status, platform, clientVersion, regressionOnly, q, sort, order, page, limit } =
      parsed.data;

    const conditions: SQL[] = [];

    if (status) {
      conditions.push(eq(issues.status, status));
    }

    if (regressionOnly) {
      conditions.push(eq(issues.isRegression, true));
    }

    if (platform) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM crash_reports cr WHERE cr.issue_id = ${issues.id} AND cr.platform = ${platform})`,
      );
    }

    if (clientVersion) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM crash_reports cr WHERE cr.issue_id = ${issues.id} AND cr.client_version = ${clientVersion})`,
      );
    }

    if (q && q.trim()) {
      const pattern = `%${q.trim()}%`;
      conditions.push(
        or(
          ilike(issues.title, pattern),
          ilike(issues.culpritFrame, pattern),
          ilike(issues.exceptionType, pattern),
          sql`EXISTS (SELECT 1 FROM crash_reports cr WHERE cr.issue_id = ${issues.id} AND cr.raw_traceback ILIKE ${pattern})`,
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const sortCol = sort === "occurrence_count" ? issues.occurrenceCount : issues.lastSeenAt;
    const orderBy = order === "asc" ? asc(sortCol) : desc(sortCol);
    const offset = (page - 1) * limit;

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(issues)
      .where(whereClause);

    const rows = await db
      .select()
      .from(issues)
      .where(whereClause)
      .orderBy(orderBy, desc(issues.lastSeenAt))
      .limit(limit)
      .offset(offset);

    const items = await fetchIssueSummaries(db, rows);

    return reply.send({
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  });

  app.get("/api/issues/:id", async (req, reply) => {
    const param = IdParamSchema.safeParse(req.params);
    if (!param.success) {
      return reply.code(400).send({ error: "Invalid issue ID" });
    }

    const issue = await fetchIssueSummaryById(db, param.data.id);
    if (!issue) {
      return reply.code(404).send({ error: "Issue not found" });
    }

    const [reports, environments] = await Promise.all([
      fetchIssueReports(db, param.data.id, 50),
      fetchEnvironmentMatrix(db, param.data.id),
    ]);

    return reply.send({ issue, reports, environments });
  });

  app.patch("/api/issues/:id", async (req, reply) => {
    const param = IdParamSchema.safeParse(req.params);
    if (!param.success) {
      return reply.code(400).send({ error: "Invalid issue ID" });
    }

    const parsed = UpdateIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid update payload",
        details: parsed.error.flatten(),
      });
    }

    const [existing] = await db
      .select()
      .from(issues)
      .where(eq(issues.id, param.data.id))
      .limit(1);

    if (!existing) {
      return reply.code(404).send({ error: "Issue not found" });
    }

    const updateFields: Partial<typeof issues.$inferInsert> = {};

    if (parsed.data.status !== undefined) {
      updateFields.status = parsed.data.status;
      if (parsed.data.status === "fixed") {
        updateFields.isRegression = false;
        const [latest] = await db
          .select({ clientVersion: crashReports.clientVersion })
          .from(crashReports)
          .where(eq(crashReports.issueId, existing.id))
          .orderBy(desc(crashReports.createdAt))
          .limit(1);
        updateFields.lastFixedVersion = latest?.clientVersion ?? existing.lastFixedVersion;
      } else if (parsed.data.status === "ignored") {
        updateFields.isRegression = false;
      }
    }

    if (parsed.data.severity !== undefined) {
      updateFields.severity = parsed.data.severity;
    }

    if (parsed.data.linkedPrUrl !== undefined) {
      updateFields.linkedPrUrl = parsed.data.linkedPrUrl;
    }

    if (parsed.data.triageNotes !== undefined) {
      updateFields.triageNotes = parsed.data.triageNotes;
    }

    await db.update(issues).set(updateFields).where(eq(issues.id, existing.id));

    const updated = await fetchIssueSummaryById(db, existing.id);
    if (!updated) {
      return reply.code(500).send({ error: "Failed to reload updated issue" });
    }

    wsHub.broadcast({
      type: "ISSUE_UPDATED",
      timestamp: new Date().toISOString(),
      payload: { issue: updated },
    });

    return reply.send({ issue: updated });
  });
}
