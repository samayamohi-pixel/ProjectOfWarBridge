# WarBridge

A responsive React + Vite frontend with a Flask backend implementing the WarBridge workflow. SQLite is available only for explicit local development and tests; production requires PostgreSQL.

## Current deployment

- Canonical frontend: <https://project-of-war-bridge.vercel.app>
- Backend API: <https://projectofwarbridge-1.onrender.com>
- Database: Render PostgreSQL
- Vercel variable: `VITE_API_BASE_URL=https://projectofwarbridge-1.onrender.com`
- Render CORS origin: `https://project-of-war-bridge.vercel.app`

`warbridge.vercel.app` currently serves an older, separate static preview containing fictional listings and sample/preview labels. Do not delete, disconnect, or redirect that Vercel project/domain without reviewing ownership and receiving explicit approval. The `project-of-war-bridge.vercel.app` domain is canonical.

## Run locally

```bash
pnpm install
pnpm dev
```

In a second terminal, set explicit development configuration and start the backend:

```powershell
$env:WARBRIDGE_ENV = "development"
$env:WARBRIDGE_DB = ".\warbridge-demo.db"
$env:SECRET_KEY = "local-development-only-change-this"
python -m pip install -r backend_requirements.txt
python seed_demo.py
python app.py
```

The browser talks to the Flask backend through `/api/...`; it never connects to SQLite or PostgreSQL directly. During local development, Vite proxies `/api` requests to `http://127.0.0.1:5000`, so leave `VITE_API_BASE_URL` empty. Start the frontend and backend in separate terminals. The known fallback key is available only in explicit development mode. Never use it in a deployment.

For a separately deployed frontend, set `VITE_API_BASE_URL` to the backend's HTTP(S) origin, for example `https://api.example.com`. Do not put `DATABASE_URL`, `WARBRIDGE_DB`, a PostgreSQL connection string, or any database credential in a `VITE_*` variable because Vite exposes those values to the browser. Configure the backend's `CORS_ALLOWED_ORIGINS` with the exact frontend origin and use `SESSION_COOKIE_SAMESITE=None` only with HTTPS when the frontend and backend are on different sites.

`seed_demo.py` creates fictional sample records for the full walkthrough: demo resident, NGO, host and administrator accounts; pending/completed requests; public and pending listings; a private SOS queue entry; an alert; and an open report. The generated temporary password is for local development only. The command exits before connecting to a database unless `WARBRIDGE_ENV=development`, and demo accounts using `@warbridge.local` cannot sign in outside development/test. Rerunning it leaves existing records unchanged. Never run it against production. Existing records are not automatically removed; obtain a verified backup and explicit approval before any demo-data deletion.

Create the first administrator account with:

```bash
python create_admin.py
```

The script asks for a username, email, and password and stores only a password hash. Set the same environment variables before running it.

Displaced people, hosts, and NGOs can register through the sign-in form. Host and NGO accounts require administrator verification. New shelters and accommodations also require separate administrator listing approval before they appear publicly.

## API areas

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/public/shelters`, `GET /api/public/accommodations`, `GET /api/public/services`, `GET /api/public/alerts`
- `POST /api/sos`, `GET /api/admin/sos`, `POST /api/requests`
- Verified NGO SOS queue: `GET /api/sos/incoming`, `POST /api/sos/<id>/claim`, `POST /api/sos/<id>/escalate`, `POST /api/sos/<id>/resolve`
- Partner verification: `GET /api/verification/status`, `POST /api/verification/submit`; Admin review/approval/rejection uses `/api/admin/users/<id>/review`, `/verify`, and `/reject`
- Admin notification visibility and retry: `GET /api/admin/notifications/failed`, `POST /api/admin/notifications/<id>/retry`
- NGO/host request handling; `POST /api/shelters`, `/api/accommodations`, `/api/services`, `GET /api/listings/mine`, `PATCH /api/listings/<type>/<id>`, and listing close/reopen actions
- Alert create/edit/archive with expiry and type management; `POST /api/ratings` and `GET /api/ratings/mine` for completed shelter/host requests
- Admin verification, listing moderation, reports, SOS monitoring, audit log, and Admin-only analytics via `GET /api/admin/analytics`
- Health checks: `GET /api/health/live`, `GET /api/health/ready`; internal metrics: `GET /api/internal/metrics`
- API information: `GET /`

Mutating API requests require the CSRF token from `GET /api/csrf`.

## Production

Production startup requires a private `SECRET_KEY` of at least 32 characters, `HTTPS_ONLY=1`, and a PostgreSQL URL. SQLite is rejected outside development/test. Session cookies are secure outside development/test. Run behind HTTPS termination with Gunicorn; do not use `python app.py` in production. If a trusted reverse proxy forwards client IP headers, set `TRUSTED_PROXY_COUNT` to the exact number of trusted proxy hops; forwarded headers are not trusted by default.

```bash
WARBRIDGE_ENV=production SECRET_KEY="<private-random-value>" HTTPS_ONLY=1 gunicorn --workers 2 --bind 127.0.0.1:5000 app:app
```

### Database configuration

SQLite remains the default for local development and demo data. For PostgreSQL, install the backend requirements and configure a PostgreSQL connection URL. The app creates missing tables and applies additive, versioned schema migrations at startup; current data is retained, and migration version 3 adds query indexes.
Migration version 4 adds partner verification review metadata and the provider-neutral emergency-notification queue without removing existing records.

Development can use either SQLite or PostgreSQL:

```powershell
# SQLite (default)
$env:WARBRIDGE_ENV = "development"
$env:WARBRIDGE_DB = ".\warbridge-demo.db"

# Or PostgreSQL
$env:WARBRIDGE_ENV = "development"
$env:WARBRIDGE_DEVELOPMENT_DATABASE_URL = "postgresql://localhost:5432/warbridge_dev"
$env:WARBRIDGE_DB_POOL_SIZE = "5"
$env:WARBRIDGE_DB_CONNECTION_TIMEOUT = "10"
```

In production, set `WARBRIDGE_DATABASE_URL` (or server-side `DATABASE_URL`) to the PostgreSQL URL. Keep it only in Render's private backend environment; it must never be set in Vercel or a `VITE_*` variable. In tests, only `WARBRIDGE_TEST_DATABASE_URL` is used for PostgreSQL, and it is rejected if it matches the production URL. SQLite at `WARBRIDGE_DB` is allowed only in explicit development/test mode.

### Local PostgreSQL integration tests

`docker-compose.yml` starts only a disposable PostgreSQL 16 test service. It binds to loopback port `54329`, uses trust authentication only inside this local test container, and has no persistent volume. Do not reuse this configuration for production. The PostgreSQL test URL is deliberately separate from production settings.

Run the full backend suite with PostgreSQL enabled, then the frontend checks and build:

```powershell
docker compose up -d --wait postgres
python -m pip install -r backend_requirements.txt
$env:WARBRIDGE_ENV = "test"
$env:WARBRIDGE_TEST_DATABASE_URL = "postgresql://warbridge_test@localhost:54329/warbridge_test"
$env:SECRET_KEY = (python -c "import secrets; print(secrets.token_hex(32))")
python -m unittest discover -s tests -p "test_postgres.py" -v
python run_tests.py
node --test tests/frontend-localization.test.mjs
npx tsc --noEmit
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
docker compose down -v
```

`run_tests.py` fails if any test is skipped, including PostgreSQL tests. Keep the PostgreSQL service running while executing the commands; `docker compose down -v` removes the disposable container and its data when finished. GitHub Actions runs the same PostgreSQL integration tests and checks against its own disposable PostgreSQL service.

The Playwright suite starts its own temporary SQLite backend and generates ephemeral test accounts and administrator credentials for each run. It does not use real credentials or connect to a production database.

To preserve records when moving an existing SQLite demo database to a new, empty PostgreSQL database, set the PostgreSQL target URL and run the importer before switching the application over:

```powershell
$env:WARBRIDGE_ENV = "production"
$env:SECRET_KEY = "<private-random-value-at-least-32-characters>"
$env:HTTPS_ONLY = "1"
$env:WARBRIDGE_DATABASE_URL = "postgresql://localhost:5432/warbridge"
python migrate_sqlite_to_postgres.py --source .\warbridge-demo.db
```

The importer refuses to copy into tables that already contain records, preserves existing IDs and related records, and commits the copy as one transaction. Back up the source database first. Do not point the importer at a production target containing data.

### SQLite backups

The backup utility creates timestamped SQLite snapshots, runs `PRAGMA integrity_check`, and verifies each archive by restoring it into an isolated temporary database. It supports authenticated AES-256-GCM encrypted output. Backups remain unencrypted unless `--encrypt` is passed.

Configure the backup location, log file, and retention. Retention keeps backups within the configured age plus the newest configured count (defaults: 30 days and 14 files):

```powershell
$env:WARBRIDGE_ENV = "development"
$env:WARBRIDGE_DB = ".\warbridge.db"
$env:WARBRIDGE_BACKUP_DIR = "D:\secure-backups"
$env:WARBRIDGE_BACKUP_RETENTION_DAYS = "30"
$env:WARBRIDGE_BACKUP_RETENTION_COUNT = "14"
$env:WARBRIDGE_BACKUP_ENCRYPTION_KEY = "<URL-safe-base64-32-byte-key>"
python db_backup.py backup --encrypt
```

Generate a key once and store it outside the repository in a protected secret store; never put it in source control or beside the encrypted archives:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Backup commands emit structured JSON logs to the console and to `warbridge-backup.log` in the backup directory; override the file location with `WARBRIDGE_BACKUP_LOG`. To test an archive without changing the live database, run:

```powershell
$env:WARBRIDGE_ENV = "development"
$env:WARBRIDGE_DB = ".\warbridge.db"
python db_backup.py verify --input D:\secure-backups\warbridge-backup-20261126T001200Z.sqlite3.enc
```

The verifier decrypts when needed, restores into a temporary database, and checks its integrity. Encrypted archives require the same key used to create them; losing or rotating that key makes those archives unrecoverable.

Schedule the one-shot `backup` command with the operating system scheduler so failures and process restarts are managed outside the web app. On Windows, create a daily Task Scheduler task that runs the project's `.venv\Scripts\python.exe` with arguments `db_backup.py backup --encrypt`, set the working directory to the project folder, and run it as the account that owns the backup configuration. On Linux, a cron entry can source a protected environment file:

```cron
15 2 * * * . /etc/warbridge/backup.env && cd /srv/warbridge && WARBRIDGE_ENV=development /srv/warbridge/.venv/bin/python db_backup.py backup --encrypt
```

Before restoring, stop the application and explicitly confirm replacement. The utility makes and verifies a timestamped safety copy of the current database before atomically installing the restored file:

```powershell
$env:WARBRIDGE_ENV = "development"
$env:WARBRIDGE_DB = ".\warbridge.db"
python db_backup.py --database .\warbridge.db restore --input D:\secure-backups\warbridge-backup-20261126T001200Z.sqlite3.enc --confirm-restore
```

The backup utility is SQLite-only and refuses to run when PostgreSQL is configured. For PostgreSQL, use the managed provider's backup/restore tooling or PostgreSQL-native backups. Backups contain sensitive contact and SOS data; encrypt them and store them only in access-controlled, off-site storage. The code prepares local encrypted archives but does not connect to a cloud backup provider.

### Logs and monitoring

The application writes JSON structured logs to stdout. Set `WARBRIDGE_LOG_LEVEL` to `DEBUG`, `INFO` (default), `WARNING`, `ERROR`, or `CRITICAL`. Each request gets a validated `X-Request-ID` (or `X-Correlation-ID`) and returns it in the `X-Request-ID` response header. Request logs include the method, path (not query string), status, and duration. Authentication, account-block, SOS lifecycle, listing moderation, report-decision, and database failure events use safe event fields; request bodies, passwords, CSRF tokens, contact details, addresses, and SOS text are not logged.

`GET /api/health/live` is a database-independent process liveness check. `GET /api/health/ready` checks database connectivity and the current schema migration version. `GET /api/internal/metrics` returns aggregate Prometheus-format metrics and is Admin-only by default. To allow an internal scraper without an Admin session, configure a random `WARBRIDGE_METRICS_TOKEN` of at least 32 characters and send it as `Authorization: Bearer <token>`. Keep the endpoint on a private network or behind HTTPS and store the token in the monitoring service's secret store.

Connect the JSON stdout stream and health/metrics endpoints to an external monitoring service such as your deployment platform's log collector and Prometheus-compatible scraper. Configure alerting for repeated database errors, non-2xx readiness checks, elevated 5xx responses, and unresolved SOS counts. Keep request-body and query-string logging disabled in proxies and monitoring agents as well; do not attach raw request/response payloads.

### Localization

The language selector supports English, Hindi, and Arabic. English is the complete fallback resource. Hindi and Arabic resources are draft structures with missing entries falling back to English; they are not production-ready translations and require native-language and safeguarding review. Arabic sets the document direction to RTL and uses locale-aware number, date, and phone formatting. Review the rendered dashboards, dialogs, mobile layout, and right-to-left spacing after any translation changes.

Run the focused localization checks and frontend type/build checks with:

```powershell
node --test tests/frontend-localization.test.mjs
npx tsc --noEmit
pnpm build
```

### Identity verification adapter

New NGO/Host registrations enter `Submitted`; administrators can mark a case `Under review`, approve it with an optional expiry, or reject it with review notes. Review changes and expiry events are audited. `/api/verification/status` returns the signed-in partner's state, and `/api/verification/submit` is available only when a provider is configured. `WARBRIDGE_VERIFICATION_PROVIDER=mock` is development-only; the default is `disabled`. The mock records a submission only. It does not collect documents or verify identity. Approval remains a manual administrator decision, and expired approvals lose access to partner actions and public listings.

### Emergency notification adapter

The adapter exposes Email, SMS, WhatsApp, and push-notification channels and Queued, Sent, Failed, and Retried states. Notifications are queued only when a development mock is explicitly selected and a channel recipient is configured. Administrators can inspect failed delivery metadata at `GET /api/admin/notifications/failed` and retry eligible records at `POST /api/admin/notifications/<id>/retry`; recipient values and SOS details are never returned by that endpoint or written to structured logs. Retries use bounded exponential backoff. The development mock is not a real dispatch service and must not be used to claim that a person was contacted.

`WARBRIDGE_SOS_ESCALATION_TIMEOUT_SECONDS` defaults to 900 seconds. The timeout is checked when an Admin or verified NGO opens the SOS queue; overdue unclaimed SOS records are marked escalated and become visible to administrators. This is not a continuously running scheduler and does not guarantee a response. Real email/SMS/WhatsApp/push delivery, credentials, recipient routing, monitoring, and a staffed response procedure must be selected and tested before any pilot. WarBridge is not an emergency service; call local emergency services when appropriate.

Production still needs an external monitoring/alerting service, a supported shared database, encrypted off-site backup storage, locally reviewed emergency escalation procedures, native-language review, and a safeguarding/security review. Partner approval is a manual administrative decision only: WarBridge does not collect identity documents or independently verify identity.

### Embedded preview and session cookies

Framing and cross-origin API access are deny-by-default. Configure exact origins for the deployment; do not use wildcards:

```text
FRAME_ANCESTORS="'self',https://your-preview.example"
CORS_ALLOWED_ORIGINS=https://your-preview.example
SESSION_COOKIE_SAMESITE=None
```

`FRAME_ANCESTORS` accepts `'none'` (the default), `'self'`, or comma-separated HTTP(S) origins. `CORS_ALLOWED_ORIGINS` accepts comma-separated HTTP(S) origins. Cross-site session cookies require HTTPS, `HTTPS_ONLY=1`, and `SESSION_COOKIE_SAMESITE=None`; the application rejects `SameSite=None` without secure cookies. In production, set `CORS_ALLOWED_ORIGINS=https://project-of-war-bridge.vercel.app` only. The frontend sends credentials, and the backend responds with credentialed CORS headers only for this explicit allowlist.

## Production operational requirements

These are recommended operational settings, not claims that a provider feature is configured:

- **Render environment:** `WARBRIDGE_ENV=production`, `HTTPS_ONLY=1`, a private `SECRET_KEY` of at least 32 random characters, `WARBRIDGE_DATABASE_URL` (private PostgreSQL URL), `CORS_ALLOWED_ORIGINS=https://project-of-war-bridge.vercel.app`, and `SESSION_COOKIE_SAMESITE=None`. Keep emergency/identity providers disabled until separately configured and reviewed.
- **Vercel environment:** `VITE_API_BASE_URL=https://projectofwarbridge-1.onrender.com`. Every `VITE_*` value is bundled into browser code. Never put database credentials or private keys in Vercel. Any Vercel environment-variable change requires a new deployment.
- **No deployment settings are changed by repository edits.** Confirm the active values in each provider's private dashboard; this repo has no checked-in `vercel.json` or `render.yaml`.

### PostgreSQL backup and recovery

The `db_backup.py` utility is SQLite-only and is not a Render PostgreSQL backup. Until the Render plan's managed snapshot/restore capability is confirmed and tested, PostgreSQL backups are a manual operational requirement.

Recommended minimum: make a protected PostgreSQL backup daily and before each migration/release; retain 30 days of daily backups; restrict access to the named platform owner and backup operator; encrypt exports and store them outside the application account. Check Render's current plan and dashboard for managed PostgreSQL backup/restore options and retention limits. If using a PostgreSQL-native export, use `pg_dump` from a secured operator environment with credentials supplied by a protected secret store, not in command text, repository files, or logs.

Restore into a separate PostgreSQL instance first, then validate schema readiness, representative record counts, authentication, listings, and SOS visibility before any approved cutover. Perform a restore exercise at least quarterly and record the result. If the database is lost, pause affected operations, notify the response owner, restore the latest verified backup to a separate instance, validate it, and cut over only after approval. Target recovery point and recovery time depend on the configured Render plan and operator response; neither is currently verified. Backups include sensitive SOS/contact data.

### Monitoring and alerts

Configure an external monitor (credentials stay in its secret store) to check `GET /api/health/live` and `GET /api/health/ready` over HTTPS. Alert on repeated readiness failure, HTTP 5xx increases, database connection errors in Render logs, Render service restarts/crashes, Vercel deployment failures, and any unresolved SOS older than the response team's approved threshold. A starting alert policy could be any unresolved SOS older than 15 minutes, but that threshold requires human approval and staffing coverage. `GET /api/internal/metrics` is admin-only by default; if scraped with `WARBRIDGE_METRICS_TOKEN`, keep the token private and restrict network access. The escalation timeout is checked only when the SOS queue is viewed; it is not a background monitor or a guarantee of response.

### Emergency notification and human response

The production provider is disabled by default; disabled means no external notification is sent or confirmed. A development `mock` provider is allowed only in development and simulates success for testing; any `Sent` status from that mock is not proof that a person was contacted. `Queued` means a record awaits an attempt; `Sent` means an enabled real provider reported successful dispatch, not that the recipient read or acted on it. No real email, SMS, WhatsApp, or push provider is configured in this repository.

Before enabling delivery, select a provider, configure private credentials and recipient routing, verify consent and escalation rules, define bounded retry/dead-letter handling, monitor delivery failures, assign a staffed human response owner and backup, and complete safeguarding review. WarBridge is not a replacement for local emergency services. Users should contact local emergency services when appropriate. SOS response depends on real staffing and notification configuration.

### Privacy, terms, retention, and safeguarding

The About dialog contains explicit **placeholder** privacy and terms notices, not legal advice or a published policy. Before launch, replace them with reviewed notices defining data controller/contact, purpose and lawful basis, user rights, retention/deletion, incident reporting, and terms/limitations. Minimize retention of SOS/contact details; define a retention schedule and secure deletion process with the safeguarding owner. SOS names, phone numbers, precise locations, and messages are sensitive: restrict access to authorized, assigned responders, never expose them in routine logs, and document access/revocation. Admins are responsible for manual NGO/host review, approval notes, expiration, and follow-up. Approval is not independent identity verification. Establish safeguarding escalation, consent, child/vulnerable-person handling, and incident-response procedures before any pilot.

### Localization review checklist

English (`en.json`) is the complete source language. Hindi and Arabic are drafts and fall back per key to English; they are not reviewed/production-ready. Before launch, have native speakers and safeguarding reviewers check meaning and safety language, placeholders and interpolation, dates/numbers/phone numbers, every dialog and error state, mobile widths, and Arabic RTL alignment, navigation, focus order, and mixed-script content. Record reviewer/date and rerun localization, type, E2E, and RTL checks after changes.

## Safety and implementation boundaries

An SOS is stored in a private database queue; it is not sent to emergency services, and no response is guaranteed. A verified NGO must explicitly claim it before contact/location details are released. Escalation changes its state and exposes it to administrators; it does not dispatch an external alert.

The app cannot determine identity or intent. NGOs, hosts, and shelters must make access decisions and screen people in person. Women-only eligibility is self-declared, not identity verification. Alerts are in-app only, not SMS or push. Listing freshness depends on partner updates. A real identity/document-check integration, managed production monitoring and encrypted backup storage, human-reviewed translations, and a security and safeguarding review are still required before real deployment.

## Development

The Make environment already manages the preview server.

- `pnpm build` — production frontend build
- `pnpm format` — project formatter
- `python run_tests.py` — backend regression tests; fails on skipped tests
- `node --test tests/frontend-localization.test.mjs` — localization behavior and English-key coverage
- `pnpm test:e2e` — Playwright user workflows, accessibility, responsive, reduced-motion, and RTL checks
- `npx tsc --noEmit` — frontend type check

Copy `.env.example` to a local, untracked environment file or set the variables in your shell. The sample contains placeholders only; do not commit a real secret or recipient address.

## Demo and deployment checklists

### College demo

- Start the Flask API and Vite frontend with the development settings above.
- Seed only the isolated demo database, then sign in using the temporary credentials printed by the seed command.
- Walk through a displaced-user shelter/accommodation request, NGO or host acceptance, SOS claim/escalation/resolution, Admin verification and listing moderation, reports, ratings, analytics, and the audit log.
- Confirm public listings exclude unverified/blocked owners and that SOS contact/location details remain hidden until claim or escalation.
- Run backend tests, localization tests, TypeScript checking, and the frontend build before presenting.

### Pilot or production

- Choose a managed PostgreSQL provider, apply migrations, and test restore and rollback using a separate database before cutover.
- Configure HTTPS, cookies, exact CORS/frame origin allowlists, secret storage, encrypted off-site backups, retention, health monitoring, metrics scraping, and alert routing.
- Complete administrator/NGO onboarding, safeguarding review, privacy notice/consent/retention procedures, real verification-provider selection, and a staffed SOS response runbook.
- Keep identity and emergency providers disabled until credentials, recipients, human ownership, and failure/retry behavior have been verified in a non-production environment.
- Obtain native-language review for Hindi and Arabic; validate RTL layout on mobile and desktop.

### Migration rollback

Back up and verify the source database before deploying a schema migration. Migrations are additive and the application currently has no automatic schema downgrade. If startup or validation fails, restore the verified pre-deployment database snapshot to a separate database, redeploy the previous application version, and validate health, authentication, and listings before reconnecting traffic. Never test rollback by overwriting the live database.

The background image is included at `public/warbridge-camp.png`; the app does not depend on an expiring generated-image URL.
