import { readFile } from "node:fs/promises";
import { createPool } from "./db.mjs";
import { assertSafeQAMode } from "./safe-mode.mjs";

async function main() {
  assertSafeQAMode();
  const pool = createPool();
  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    const migration = await readFile(new URL("../migrations/001_initial.sql", import.meta.url), "utf8");
    await client.query("BEGIN");
    transactionStarted = true;
    await client.query(migration);
    await client.query("COMMIT");
    transactionStarted = false;
    console.info("scheduling_schema_migration_complete");
  } catch {
    if (client && transactionStarted) await client.query("ROLLBACK").catch(() => {});
    console.error("scheduling_schema_migration_failed");
    process.exitCode = 1;
  } finally {
    client?.release();
    await pool.end();
  }
}

await main();
