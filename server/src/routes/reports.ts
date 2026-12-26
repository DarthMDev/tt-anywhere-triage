import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  IngestRawLogRequestSchema,
  IngestReportRequestSchema,
  type PreviewLogResponse,
} from "@tt-triage/shared";
import type { Database } from "../db/index.js";
import { analyzeCrashInput, parseRawLog } from "../services/fingerprint.js";
import { ingestCrashReport } from "../services/ingest.js";
import type { WsHub } from "../services/wsHub.js";

function verifyIngestKey(expectedKey: string) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!expectedKey) return;
    const provided = req.headers["x-ingest-key"];
    if (typeof provided !== "string" || provided !== expectedKey) {
      return reply.code(401).send({ error: "Invalid or missing X-Ingest-Key header" });
    }
  };
}

function extractRawLogPayload(body: unknown) {
  if (typeof body === "string") {
    return IngestRawLogRequestSchema.safeParse({ rawLog: body });
  }
  return IngestRawLogRequestSchema.safeParse(body);
}

export function registerReportRoutes(
  app: FastifyInstance,
  db: Database,
  wsHub: WsHub,
  ingestApiKey: string,
): void {
  const authHook = verifyIngestKey(ingestApiKey);

  app.post(
    "/api/reports",
    {
      preHandler: authHook,
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
    },
    async (req, reply) => {
      const parsed = IngestReportRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid report payload",
          details: parsed.error.flatten(),
        });
      }
      const result = await ingestCrashReport(db, wsHub, parsed.data);
      return reply.code(result.isNewIssue ? 201 : 200).send(result);
    },
  );

  app.post(
    "/api/reports/raw-log",
    {
      preHandler: authHook,
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
    },
    async (req, reply) => {
      const parsed = extractRawLogPayload(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid raw log payload",
          details: parsed.error.flatten(),
        });
      }

      const { rawLog, ...overrides } = parsed.data;
      const extracted = parseRawLog(rawLog);
      const result = await ingestCrashReport(db, wsHub, {
        rawTraceback: extracted.rawTraceback,
        consoleLogTail: extracted.consoleLogTail,
        clientVersion: overrides.clientVersion ?? extracted.detectedMetadata.clientVersion ?? undefined,
        platform: overrides.platform ?? extracted.detectedMetadata.platform ?? undefined,
        osInfo: overrides.osInfo ?? extracted.detectedMetadata.osInfo ?? undefined,
        browserInfo: overrides.browserInfo ?? extracted.detectedMetadata.browserInfo ?? undefined,
        viewport: overrides.viewport ?? extracted.detectedMetadata.viewport ?? undefined,
        districtOrZone:
          overrides.districtOrZone !== undefined
            ? overrides.districtOrZone
            : extracted.detectedMetadata.districtOrZone,
        reporterTag: overrides.reporterTag,
      });

      return reply.code(result.isNewIssue ? 201 : 200).send(result);
    },
  );

  app.post(
    "/api/reports/preview",
    {
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
    },
    async (req, reply) => {
      const parsed = extractRawLogPayload(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid raw log payload",
          details: parsed.error.flatten(),
        });
      }

      const extracted = parseRawLog(parsed.data.rawLog);
      const analysis = analyzeCrashInput(extracted.rawTraceback, extracted.consoleLogTail);
      const response: PreviewLogResponse = {
        exceptionType: analysis.exceptionType,
        title: analysis.title,
        culpritFrame: analysis.culpritFrame,
        fingerprint: analysis.fingerprint,
        severity: analysis.severity,
        parsedFrames: analysis.parsedFrames,
        rawTraceback: analysis.rawTraceback,
        consoleLogTail: analysis.consoleLogTail,
        detectedMetadata: extracted.detectedMetadata,
      };
      return reply.send(response);
    },
  );
}
