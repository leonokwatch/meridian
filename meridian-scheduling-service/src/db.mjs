import pg from "pg";
import { assertDatabaseConnectionMode, assertDatabaseUrl } from "./safe-mode.mjs";

const { Pool } = pg;

export function createPool(env = process.env) {
  const connectionString = assertDatabaseUrl(env);
  const connectionMode = assertDatabaseConnectionMode(env);
  return new Pool({
    connectionString,
    // Render's private PostgreSQL endpoint uses a self-signed certificate and
    // does not support CA or hostname verification. Keep TLS verification
    // mandatory for external endpoints, but do not initiate TLS on an explicit
    // same-workspace, same-region private-network connection.
    ...(connectionMode === "external_verified" ? { ssl: { rejectUnauthorized: true } } : {}),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: "meridian-scheduling-qa",
  });
}
