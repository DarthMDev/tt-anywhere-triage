import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import websocket from "@fastify/websocket";
import type { AppConfig } from "./config.js";
import type { Database } from "./db/index.js";
import { registerIssueRoutes } from "./routes/issues.js";
import { registerReportRoutes } from "./routes/reports.js";
import { registerStatsRoutes } from "./routes/stats.js";
import { registerWsRoute } from "./routes/ws.js";
import { WsHub } from "./services/wsHub.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveStaticDir(configured: string): string | null {
  const candidate = configured
    ? path.resolve(configured)
    : path.resolve(__dirname, "../../client/dist");
  const indexPath = path.join(candidate, "index.html");
  return fs.existsSync(indexPath) ? candidate : null;
}

export async function buildApp(config: AppConfig, db: Database) {
  const app = Fastify({
    logger: true,
    bodyLimit: 2 * 1024 * 1024,
  });

  const wsHub = new WsHub();

  const allowedOrigins = config.CORS_ORIGIN.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins.length === 0 ? true : allowedOrigins,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
  });

  await app.register(rateLimit, {
    global: false,
  });

  await app.register(websocket, {
    options: { maxPayload: 64 * 1024 },
  });

  // Accept raw text/plain payloads for ?log=1 dump forwarding.
  app.addContentTypeParser("text/plain", { parseAs: "string" }, (_req, body, done) => {
    done(null, body);
  });

  app.get("/api/health", async () => ({
    status: "ok",
    wsClients: wsHub.clientCount,
    timestamp: new Date().toISOString(),
  }));

  registerReportRoutes(app, db, wsHub, config.INGEST_API_KEY);
  registerIssueRoutes(app, db, wsHub);
  registerStatsRoutes(app, db);
  registerWsRoute(app, wsHub);

  const staticDir = resolveStaticDir(config.STATIC_DIR);
  if (staticDir) {
    await app.register(fastifyStatic, {
      root: staticDir,
      prefix: "/",
    });

    app.setNotFoundHandler((req, reply) => {
      if (
        req.url.startsWith("/api/") ||
        req.url === "/api" ||
        req.url.startsWith("/ws")
      ) {
        return reply.code(404).send({ error: "Not found" });
      }
      if (req.method === "GET") {
        return reply.sendFile("index.html");
      }
      return reply.code(404).send({ error: "Not found" });
    });
  }

  app.addHook("onClose", async () => {
    wsHub.close();
  });

  return { app, wsHub };
}
