# tt-anywhere-triage

Crash triage and observability dashboard for **Toontown: Anywhere** (Panda3D/Python compiled to WebAssembly via `pygbag`, wrapped in Electron and mobile webviews).

Ingests Python tracebacks, JS/WASM errors, and `?log=1` console dumps, groups duplicates by normalized SHA-256 stack-trace fingerprint, tracks regressions across builds, and streams updates to contributors over WebSockets.

All seed data in this repository is synthetic and contains no proprietary game assets or IP.

## Layout

- `shared/`: Zod schemas, enums, REST contracts, and WebSocket event envelopes (`@tt-triage/shared`)
- `server/`: Fastify 5 API, WebSocket hub, Drizzle ORM schema/migrations, stack-trace fingerprinter, and seed script (`@tt-triage/server`)
- `client/`: React 19, Vite, Tailwind CSS dashboard with URL-synced filters (`@tt-triage/client`)

See [ARCHITECTURE.md](./ARCHITECTURE.md) for data flow, fingerprinting rules, WebSocket lifecycle, and design trade-offs.

## Prerequisites

- Node.js 20+ and npm
- Docker (for local PostgreSQL 16)

## Local Setup

```bash
cd tt-anywhere-triage
cp .env.example .env
npm install

# Start PostgreSQL
docker compose up -d

# Run migrations and seed synthetic crash data
npm run db:migrate
npm run seed

# Start Fastify API (:3001) and Vite dev server (:5173)
npm run dev
```

To reset and re-seed the database:

```bash
npm run seed:reset
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Build `shared`, then run `server` and `client` in watch mode |
| `npm run build` | Typecheck and build `shared`, `server`, and `client` |
| `npm test` | Run Vitest suite (`server/src/__tests__/fingerprint.test.ts`) |
| `npm run typecheck` | Run `tsc --noEmit` across all workspaces |
| `npm run db:generate` | Generate a Drizzle SQL migration from `server/src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations to `DATABASE_URL` |
| `npm run seed` | Seed sample issues when the database is empty (`seed:reset` to wipe first) |

## Environment Variables

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://triage:triage@localhost:5432/tt_triage` | PostgreSQL connection string |
| `PORT` | `3001` | Fastify HTTP/WS port |
| `HOST` | `0.0.0.0` | Fastify bind address |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed origins |
| `INGEST_API_KEY` | *(empty)* | When set, `POST /api/reports` and `POST /api/reports/raw-log` require matching `X-Ingest-Key` header |

## API

### Ingest a structured report

```bash
curl -X POST http://localhost:3001/api/reports \
  -H "Content-Type: application/json" \
  -d '{
    "clientVersion": "0.14.2-a81c92f",
    "platform": "ios_safari",
    "osInfo": "iOS 18.2",
    "browserInfo": "Safari 18.2",
    "viewport": "390x844",
    "districtOrZone": "DonaldsDock",
    "rawTraceback": "Traceback (most recent call last):\n  File \"toontown/minigame/DistributedFishingTarget.py\", line 187, in __handleCatch\n    pos = self.avatar.getPos()\nAttributeError: '\''NoneType'\'' object has no attribute '\''getPos'\''"
  }'
```

### Ingest a raw `?log=1` console dump

Accepts either `text/plain` or JSON (`{ "rawLog": "...", "clientVersion": "..." }`). Add `-H "X-Ingest-Key: <key>"` if `INGEST_API_KEY` is configured.

```bash
curl -X POST http://localhost:3001/api/reports/raw-log \
  -H "Content-Type: text/plain" \
  --data-binary @crash.log
```

### Endpoints

- `GET /api/health`: liveness and active WebSocket client count
- `POST /api/reports`: structured crash ingestion
- `POST /api/reports/raw-log`: raw `?log=1` text/JSON ingestion
- `POST /api/reports/preview`: parse and fingerprint without writing to Postgres
- `GET /api/issues`: paginated, sortable, filterable list (`status`, `platform`, `clientVersion`, `regressionOnly`, `q`, `sort`, `order`, `page`, `limit`)
- `GET /api/issues/:id`: issue metadata, environment matrix, and recent 50 reports
- `PATCH /api/issues/:id`: update `status`, `severity`, `linkedPrUrl`, or `triageNotes`
- `GET /api/stats`: open/critical counts, 24h volume, regressions, top platform, and known builds
- `GET /ws`: real-time event stream (`REPORT_INGESTED`, `ISSUE_UPDATED`, `REGRESSION_DETECTED`)

## Production Deployment

`docker-compose.prod.yml` builds the monorepo into a single Node image (Fastify serves `client/dist` alongside `/api` and `/ws`), runs Drizzle migrations automatically on startup (`AUTO_MIGRATE=true`), and keeps Postgres on the internal Compose network.

1. Configure `.env` with strong secrets:

   ```bash
   POSTGRES_PASSWORD=<strong-password>
   INGEST_API_KEY=<random-hex-token>
   CORS_ORIGIN=https://triage.example.com
   APP_PORT=3001
   ```

2. Build and start the stack:

   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```

3. Point a reverse proxy (Caddy, nginx) or Cloudflare Tunnel at `http://127.0.0.1:3001` with WebSocket support enabled for `/ws`. The container binds to `127.0.0.1` so it is not exposed directly on the host interface.

4. **Access control:** The dashboard and `PATCH /api/issues/:id` do not implement user authentication. Put Cloudflare Access or reverse-proxy auth in front of the public subdomain so only contributors can view and update issues. Sidecar forwarders running on the same host can bypass public auth and POST directly to `http://127.0.0.1:3001/api/reports/raw-log` with the `X-Ingest-Key` header.
