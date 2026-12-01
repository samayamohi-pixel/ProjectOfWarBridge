# WarBridge production-readiness report

**Reviewed:** 2026-12-01
**Branch:** `production-readiness-20261201`
**Scope:** Repository configuration and public deployment responses. No Render/Vercel settings or production database were accessed or changed.

## Architecture and deployment

The existing architecture is preserved:

```text
React/Vite browser app -> Flask API -> PostgreSQL
```

- Canonical frontend: <https://project-of-war-bridge.vercel.app>
- Backend: <https://projectofwarbridge-1.onrender.com>
- Database: Render PostgreSQL
- Vercel frontend variable (operator-reported): `VITE_API_BASE_URL=https://projectofwarbridge-1.onrender.com`
- Backend CORS origin (operator-reported): `https://project-of-war-bridge.vercel.app`

The browser uses `/api/...` endpoints and an optional `VITE_API_BASE_URL` HTTP(S) origin. It contains no PostgreSQL client or credential. `src/api.ts` rejects URLs with credentials, paths, query strings, and non-HTTP(S) protocols. Database URLs are read only by backend `database.py`.

The current app routes requests through Flask. `GET /` now returns API service metadata without depending on the database; existing health routes remain unchanged.

## Audit findings

| Area | Finding |
| --- | --- |
| Frontend API routing | Uses `/api/...`; `VITE_API_BASE_URL` is restricted to a backend origin. |
| Database credentials | No database URL/credential is read by frontend code. Production backend accepts only server-side `WARBRIDGE_DATABASE_URL` or `DATABASE_URL`. Production now fails closed if PostgreSQL is not configured rather than silently using SQLite. |
| HTTPS and secret key | Outside development/test, startup requires `HTTPS_ONLY=1` and a `SECRET_KEY` at least 32 characters long. No value is included in this report or source. |
| CORS | The Flask parser rejects `*`, non-HTTPS production origins, credentials, paths, and malformed entries. CORS is deny-by-default. The live Render value was not independently inspected. Configure only `https://project-of-war-bridge.vercel.app`. |
| PostgreSQL migrations | Schema versions 1–4 use create-if-missing, additive column/index operations, and metadata updates. They contain no drop/truncate/delete operation and preserve records. A PostgreSQL migration/restore check still must be performed against a separate database before release. |
| Tracked secrets | Tracked environment-like files contain only `.env.example`; `.gitignore` ignores `.env*` except that safe template. A Gitleaks CI scan was added; CI has not yet run on this branch. No production credentials were accessed. |
| Deployment config | No Vercel- or Render-specific manifest (`vercel.json`, `render.yaml`, or `.vercel` config) was found. `.figma/make/site.json` is repository-owned Figma Make page metadata; it now sets a WarBridge title and allows indexing. |
| Canonical domain | Public inspection found `warbridge.vercel.app` serves a separate static preview with fictional listings and explicit sample/preview labels. `project-of-war-bridge.vercel.app` serves the current app but its inspected HTML had generic Figma metadata and `noindex`. The stale domain/project was not changed. The repository metadata fix requires a normal deployment before its live effect can be confirmed. |

Operator-supplied deployment settings above are recorded as provided, not verified in the Render or Vercel dashboards.

## Required environment variables

### Vercel — frontend

| Variable | Required value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://projectofwarbridge-1.onrender.com` |

All `VITE_*` values are shipped to the browser. Do not put database URLs, passwords, private API keys, notification credentials, or other server secrets in Vercel. A Vercel environment-variable change takes effect only after a new deployment.

### Render — Flask backend

| Variable | Required value or handling |
| --- | --- |
| `WARBRIDGE_ENV` | `production` |
| `HTTPS_ONLY` | `1` |
| `SECRET_KEY` | Private random secret, at least 32 characters; store only in Render's private environment. |
| `WARBRIDGE_DATABASE_URL` | Private Render PostgreSQL URL; server-side only. `DATABASE_URL` is accepted as a server-side fallback. |
| `CORS_ALLOWED_ORIGINS` | `https://project-of-war-bridge.vercel.app` (exact origin, no wildcard). |
| `SESSION_COOKIE_SAMESITE` | `None` for the cross-site Vercel-to-Render session; requires secure HTTPS cookies. |

Keep `WARBRIDGE_EMERGENCY_PROVIDER` and `WARBRIDGE_VERIFICATION_PROVIDER` disabled until their integrations and procedures have been reviewed. Optional metrics access uses `WARBRIDGE_METRICS_TOKEN`; keep it in the monitoring secret store and never in Vite configuration. Confirm actual values and secret lengths in Render without copying secrets into this report.

## Canonical-domain cleanup

`project-of-war-bridge.vercel.app` is the canonical frontend. The repo's generated site metadata and HTML canonical link now use it. No hard-coded `warbridge.vercel.app` application/API origin was found in the app source.

Do not delete, disconnect, transfer, or redirect `warbridge.vercel.app` automatically. A project owner must verify the old project's ownership and intended status, decide whether to retain or redirect it, and approve the exact dashboard change. Its public preview currently labels content fictional, but users could still confuse the domain with the live service.

## Demo data and safe launch procedure

`seed_demo.py` creates only fictional development records: demo resident, NGO, host, pending NGO, and admin accounts; example listings and alert; pending/completed requests; a demonstration SOS; and a sample report. The generated shared temporary password is printed only by the development seed. The command now rejects non-development mode before importing the application/database. Production login excludes `@warbridge.local` demo accounts.

No production/demo record is automatically deleted. Before launch:

1. Confirm production is connected to the expected Render PostgreSQL service and `WARBRIDGE_ENV=production`.
2. Confirm no demo records are being used as live listings or accounts. Review records with an authorized admin; do not run the seed script.
3. If any demo data is identified, take and verify an independent PostgreSQL backup first. Obtain explicit owner approval for a narrowly scoped deletion plan and review its foreign-key impact. This change adds no deletion command or migration.
4. Validate the public app, admin review, data access, and alert procedures using a separate test environment.

The canonical app source has no production labels such as “sample data”, “frontend only”, or “preview only”. The separate old Vercel preview does have sample/preview copy and requires the manual domain review above.

## Backups and recovery

The repository's `db_backup.py` is SQLite-only. It is not a PostgreSQL backup and is not connected to a cloud provider. No PostgreSQL backup provider, schedule, retention, access list, or restore has been verified; backups are a manual operational requirement until confirmed.

Recommended baseline, to be approved by the service owner:

- Daily PostgreSQL backups and a backup before each migration/release.
- 30-day daily retention, adjusted to the Render plan and legal/data-retention requirements.
- Access limited to the designated Render service owner and backup operator; encrypt exports and store them outside the application account.
- Restore exercise quarterly into a separate PostgreSQL instance; record the date, validation, and operator.
- Validate schema readiness, representative record counts, authentication, public listings, SOS privacy, and admin access before any approved cutover.
- If data is lost, pause affected operations, notify the response owner, restore the latest verified backup to a separate instance, validate it, and only cut over with owner approval. Actual RPO/RTO depend on the plan and staff response and are not established.

Manual operator actions: confirm which managed backup/snapshot and point-in-time restore options the current Render plan provides, enable them if available, set and record retention, name authorized operators, schedule any required `pg_dump` export using protected credentials, and test restore. Never send a live database URL to this repo or a support channel.

## Monitoring and operational alerts

No third-party monitoring credentials or alert service are configured in the repository. Configure an HTTPS monitor for:

- `GET /api/health/live` — process liveness.
- `GET /api/health/ready` — database and schema readiness.
- HTTP 5xx increases and database connection failures in Render logs.
- High unresolved SOS count; agree a threshold with the staffed response team (a proposed starting point is any unresolved SOS older than 15 minutes).
- Render service crashes/restarts and Vercel deployment failures.

`GET /api/internal/metrics` is admin-only unless an operator configures a private `WARBRIDGE_METRICS_TOKEN`. The SOS escalation timeout is evaluated when an authorized person opens the queue; it is not a background monitor and does not guarantee a response. Alert thresholds and routing require manual ownership and validation.

## SOS and notification safeguards

The SOS endpoint creates a private database request. Current production behavior does not contact emergency services. The notification adapter supports disabled and development-mock providers only; no real delivery provider is configured.

- **Disabled:** no external send attempt and no delivery claim.
- **Development mock:** development-only simulated success for exercising the workflow; it is not a contacted person.
- **Queued:** an eligible notification record is waiting for an attempt.
- **Sent:** an enabled real provider reports dispatch success; it does not prove a recipient read/responded. A mock may exercise the `Sent` workflow state in development, but that status is simulated.

Before any real email/SMS/WhatsApp/push delivery, choose a provider; configure credentials only in Render/provider secret storage; implement and test recipient routing, opt-in and safeguarding rules, bounded retries/dead-letter handling, delivery monitoring, and a staffed human response procedure; and complete safeguarding review. WarBridge is not a replacement for local emergency services. Users should contact local emergency services when appropriate. SOS response depends on real staffing and notification configuration.

## Identity, privacy, and safeguarding

Partner verification is manual administrator approval unless a real identity provider is separately integrated. The current provider adapter is disabled by default; the development mock records submission only and does not verify identity or documents. Admins remain responsible for review, evidence handling in an approved secure process, notes, expiry, and follow-up. Do not represent account approval as independent identity verification.

The About dialog contains explicit privacy-policy and terms-of-use placeholders, not approved legal documents. Before launch, publish reviewed notices covering data purpose/access, user rights, retention and deletion, an incident contact, and the service's limits. Define a retention schedule and secure deletion process. SOS names, contact details, exact locations, and messages are sensitive; restrict them to authorized responders, keep them out of routine logs, and document access/revocation. Complete safeguarding guidance for consent, children/vulnerable people, escalation, reporting, and incidents before any pilot.

## Localization

English is the complete resource and fallback. Hindi and Arabic are incomplete drafts, not native-speaker-reviewed or production-ready. Missing keys fall back to English. Arabic document language/direction is RTL; the current tests cover direction and locale formatting.

Review checklist: native-language translation; safeguarding review of crisis/verifications wording; interpolated values; error/empty states; dates, numbers, and phone digits; mobile/dialog sizing; Arabic navigation, focus order, mixed-script text, and RTL spacing; reviewer identity/date. Re-run localization tests, typecheck, E2E, and visual RTL review.

## Remaining manual actions (no credentials or deployment changes performed)

1. Verify the exact Vercel environment variable and active production deployment; deploy repository metadata changes through the normal approved process.
2. Verify Render's required environment values and CORS allowlist privately; never share their secret values.
3. Review the old `warbridge.vercel.app` project/domain and decide whether to retain or redirect it; no domain settings were changed.
4. Configure and test Render PostgreSQL backups, retention, access, and restore.
5. Configure health/5xx/database/SOS/service/deployment alert routes and assign a staffed SOS owner.
6. Publish reviewed privacy/terms notices, retention policy, and safeguarding procedures.
7. Keep identity and emergency providers disabled until an approved provider, credentials, routing, monitoring, retries, human response, and safeguarding review are complete.
8. Obtain native-speaker review for Hindi and Arabic before labeling them production-ready.

## Validation status

Validation completed locally: backend unit suite 66 tests passed with 4 PostgreSQL integration tests skipped because Docker and the local PostgreSQL test port were unavailable; after the PostgreSQL-specific follow-up fix, the focused Flask suite passed 44/44; localization 5/5; TypeScript check passed; Vite production build passed; Playwright E2E 8/8. A concurrent E2E run exposed overlapping toast-dismiss timers; the timer race was fixed, and the sequential full suite passed. The tracked-text credential-signature scan found no matches. GitHub Actions Gitleaks secret scanning passed. The first CI run found a psycopg-specific SQL placeholder issue in the new login guard; it was corrected with a bound parameter, and the full PostgreSQL-backed CI workflow passed on the follow-up commit ([run 15](https://github.com/samayamohi-pixel/ProjectOfWarBridge/actions/runs/46559003152)). No production credentials were used. No database rows were deleted; no Render/Vercel settings were changed.
