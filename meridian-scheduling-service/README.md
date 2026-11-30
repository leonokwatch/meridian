# Meridian Scheduling Service — QA-only scaffold

This package prepares a separate Render API, private PostgreSQL database, and recovery worker. It is **not released for booking**, is not connected to Agentplace yet, and has no Google Calendar adapter. Its only operational routes are database health and an authenticated report that all scheduling capabilities are disabled. Every scheduling route returns `503 SERVICE_NOT_RELEASED` and does not read or write reservation data.

## Release gates — do not bypass

- Keep `SERVICE_MODE=qa`, `SAFE_SCHEDULING_MODE=true`, `CALENDAR_ADAPTER_ENABLED=false`, and `CALENDAR_IMPORT_COMPLETE=false`.
- Do not deploy until an isolated QA database and test-calendar scope are explicitly approved, and an owner-approved Render region is set consistently for the database, API, and worker.
- Do not create, import, update, or delete Calendar events from this scaffold. It contains no Calendar credentials or write adapter.
- Confirm the clinic timezone before enabling booking. The current configuration conflicts (`America/Denver` versus the connected Calendar account reported as `Africa/Nairobi`).
- Do not connect the Agentplace assistant to a placeholder hostname. The conversational agent remains in Safe Scheduling Mode.
- Production use, patient data, contact details, and clinical details are out of scope. Never store those data in this service.

## Local checks

Requires Node.js 20 or newer and a PostgreSQL instance only for running migrations or the live API health check.

```sh
npm ci
npm test
```

`npm run migrate` applies the idempotent initial QA schema. It requires `DATABASE_URL` and all four fail-closed QA settings to match exactly. Do not run it against production or any database containing patient information. `npm start` requires the same settings plus a random `SCHEDULING_API_TOKEN` of at least 32 characters. The token must stay in a server-side secret store and must never be pasted into chat, logs, source control, or the client. `npm run worker` is intentionally a database-checking no-op while Safe Scheduling Mode is active.

## Render preparation

1. In the owner’s Render account, inspect the Blueprint before creating resources. Choose and explicitly set an approved region for the QA database, API, and worker; use the same region for private networking. This repository does not provision Render resources.
2. Keep auto-deploy disabled. Verify all QA environment flags remain fail-closed. Add a fresh API token only in Render’s secret environment editor; never commit it.
3. After an isolated QA database is explicitly approved, provision the Blueprint and run the migration only against that QA database. Confirm the `/healthz` response reports `mode: "qa-safe"`.
4. Confirm `/v1/capabilities` is authenticated and reports all capabilities disabled. Scheduling endpoints must remain `503 SERVICE_NOT_RELEASED`.
5. Before any later integration or activation, separately complete timezone resolution, test-calendar authorization and import reconciliation, identity/authorization policy, operation recovery, verified Calendar read-after-write, concurrency and failure-injection acceptance tests, backup/restore review, and the owner’s release approval. This scaffold does not implement those gates.

The initial database migration uses one unified reservation table and a database GiST exclusion constraint for active buffered intervals. Its generated range is `[start, end + 10 minutes)`, with a fixed 30-minute appointment duration. The database schema is scaffolding only until it has been executed against an approved QA database and validated with PostgreSQL-level concurrency tests.
