import { readFile } from "node:fs/promises";
import { createPool } from "./db.mjs";
import { assertSafeQAMode } from "./safe-mode.mjs";

function safeErrorDiagnostics(error) {
  const code = typeof error?.code === "string" ? error.code : undefined;
  const severity = typeof error?.severity === "string" ? error.severity : undefined;
  const message = String(error?.message ?? "Unknown migration error")
    .replace(/\bpostgres(?:ql)?:\/\/[^\s"'\x60]+/gi, "[redacted connection URL]")
    .replace(/\b(password|passwd|pwd|token|secret|api[_-]?key)\s*([=:])\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1$2[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 500);

  return { ...(code ? { code } : {}), ...(severity ? { severity } : {}), message };
}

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
  } catch (error) {
    if (client && transactionStarted) await client.query("ROLLBACK").catch(() => {});
    console.error("scheduling_schema_migration_failed", JSON.stringify(safeErrorDiagnostics(error)));
    process.exitCode = 1;
  } finally {
    client?.release();
    await pool.end();
  }
}

await main();
