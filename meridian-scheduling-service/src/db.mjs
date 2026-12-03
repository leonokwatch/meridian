import pg from "pg";
import { assertDatabaseUrl } from "./safe-mode.mjs";

const { Pool } = pg;

export function createPool(env = process.env) {
  const connectionString = assertDatabaseUrl(env);
  return new Pool({
    connectionString,
    ssl: { rejectUnauthorized: true },
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: "meridian-scheduling-qa",
  });
}
