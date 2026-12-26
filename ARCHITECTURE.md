# Architecture

## Data Flow

```mermaid
flowchart LR
  Collector["ops/ forwarder or curl"] -->|"POST /api/reports*"| API["Fastify API"]
  UI["React Dashboard"] -->|"POST /api/reports/preview"| API
  UI -->|"POST /api/reports/raw-log"| API
  UI -->|"GET / PATCH /api/issues"| API
  API --> FP["Parser & Fingerprinter"]
  FP --> Ingest["Transactional Upsert"]
  Ingest --> PG[("PostgreSQL")]
  Ingest --> Hub["WsHub"]
  API -->|"PATCH /api/issues/:id"| Hub
  Hub -->|"REPORT_INGESTED / ISSUE_UPDATED / REGRESSION_DETECTED"| UI
```

All contracts across HTTP and WebSocket boundaries live in `@tt-triage/shared` as Zod schemas. The server validates incoming payloads and query parameters against those schemas; the client validates API responses and WebSocket envelopes against the same definitions.

## Database Schema

Two tables in PostgreSQL via Drizzle ORM:

- **`issues`**: deduplicated crash signatures keyed by a unique SHA-256 `fingerprint`. Stores workflow state (`status`, `severity`, `linked_pr_url`, `triage_notes`), regression state (`is_regression`, `last_fixed_version`), aggregate counters (`occurrence_count`, `first_seen_at`, `last_seen_at`), and the precomputed `culprit_frame`.
- **`crash_reports`**: individual occurrences referencing `issues.id` (`ON DELETE CASCADE`). Stores `raw_traceback`, structured `parsed_frames` (`JSONB`), optional `console_log_tail`, build/platform metadata, `viewport`, `district_or_zone`, and `reporter_tag`.

Indexes cover `issues.fingerprint` (unique), `issues.status`, `issues.last_seen_at`, `issues.occurrence_count`, and `crash_reports` on `(issue_id, created_at, platform, client_version)`.

When serving `GET /api/issues`, platform breakdown counts and latest client version are batch-queried for the current page IDs using `GROUP BY` and `DISTINCT ON` to avoid N+1 queries.

## Stack-Trace Parsing & Fingerprinting

Implemented in `server/src/services/fingerprint.ts`:

1. **IP scrubbing:** IPv4 and IPv6 literals are replaced with `[ip]` before storage, matching the privacy posture in `toontown-anywhere/ops/log_forwarder.py`.
2. **Metadata extraction (`?log=1` dumps):** Recognizes common `key: value` / `key=value` headers (`Build`/`Commit`/`Version`, `Platform`, `OS`, `User-Agent`/`Browser`, `Viewport`/`Screen`, `District`/`Zone`) and falls back to UA/OS sniffing to map clients into `ios_safari`, `android_webview`, `desktop_electron`, `web_browser`, or `unknown`.
3. **Traceback isolation:** Extracts Python `Traceback (most recent call last):` blocks (preserving chained `During handling of...` / `The above exception...` blocks) or JS/WASM error headers with V8 (`at fn (url:line:col)`) or Safari (`fn@url:line:col`) frames. The last 120 lines of the raw dump are retained in `console_log_tail`.
4. **Game vs. engine classification:** Normalized paths matching `(^|/)(toontown|otp)/` are flagged `is_game_code: true`. Engine, VFS, browser, and runtime paths (`panda3d/`, `direct/`, `pygbag/`, WASM chunks) remain `false` so the UI highlights actionable game code and dims boilerplate frames.
5. **Normalization & hashing:**
   - Strips URL origins, cache-busting query strings, and build/VFS mount prefixes from file paths.
   - Replaces volatile tokens (hex memory addresses, UUIDs, ISO/clock timestamps, IPs, numeric entity IDs like `doId`/`zoneId`/`avId`, long numeric runs) with stable placeholders.
   - Selects up to 5 innermost `is_game_code` frames (falling back to up to 5 innermost frames of any type). Line numbers are intentionally excluded so minor edits above a function do not split an issue.
   - Computes `sha256("v1|<exceptionType>|<file>:<func>|...")`. If no frames exist (e.g., frameless `WebGLContextLost`), hashes `v1|<exceptionType>|msg:<normalizedMessage>` instead.

## Concurrency-Safe Ingestion & Regression Detection

`ingestCrashReport` wraps the issue upsert and report insert in a single database transaction:

1. Attempts `INSERT INTO issues ... ON CONFLICT (fingerprint) DO NOTHING RETURNING *`.
2. On conflict, locks the existing row with `SELECT ... FROM issues WHERE fingerprint = $1 FOR UPDATE` so concurrent duplicate reports serialize cleanly without unique-constraint errors.
3. If the locked issue has `status = 'fixed'` and the incoming `client_version` is newer than `last_fixed_version` (semver comparison when both match `v?X.Y.Z`, otherwise any different non-`unknown` build tag), the issue is reopened with `is_regression = true` and broadcasts `REGRESSION_DETECTED` after commit.
4. Otherwise increments `occurrence_count`, updates `last_seen_at`, and broadcasts `REPORT_INGESTED`.

When a contributor marks an issue `fixed` via `PATCH /api/issues/:id`, the server records the latest seen `client_version` in `last_fixed_version` and clears `is_regression`. Older cached clients reporting the same crash after a fix do not falsely trigger a regression.

## WebSocket Lifecycle

- **Server (`server/src/services/wsHub.ts`):** Tracks each socket with an `isAlive` flag and runs a 30-second ping/pong sweep (`unref()`'d so it never blocks shutdown). Stale sockets are terminated and removed. Events are validated with `WsEventSchema` before broadcast.
- **Client (`client/src/hooks/useWebSocket.ts`):** Connects to `/ws` using the current origin (proxied in Vite dev). On disconnect, reconnects with exponential backoff (`1s -> 2s -> 4s -> ...`, capped at `30s`) plus up to `400ms` jitter. Supports a **Pause Live** toggle that buffers incoming events in memory and shows a queued count badge so rows do not jump while a contributor is triaging.

## Trade-offs

- **PostgreSQL `ILIKE` search vs. dedicated search index:** For a small-to-medium triage volume, indexed filters plus `ILIKE` across `title`, `culprit_frame`, `exception_type`, and `raw_traceback` avoid extra infrastructure. At high report volume, moving to a `tsvector` GIN column or external search store would be the first upgrade.
- **No line numbers in fingerprints:** Prioritizes stability across routine patches at the rare cost of collapsing two distinct crashes inside the same function with the same exception type.
- **Re-fetch on WS ingestion vs. pure optimistic merge:** On `REPORT_INGESTED` and `REGRESSION_DETECTED`, the client re-fetches the active filtered page and KPI summary so server-side sorting, filtering, and 24h counts stay exact.
- **Optional ingest API key:** Enforcing `X-Ingest-Key` only when `INGEST_API_KEY` is non-empty keeps local setup frictionless while letting production deployments lock down `/api/reports*`.
- **Single-process WS hub:** Broadcasting in memory fits a single API instance; horizontal scaling would require a pub/sub backplane (e.g., Postgres `LISTEN/NOTIFY` or Redis).
