import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

it("logs the startup phase and sanitized error metadata without exposing secrets or raw errors", () => {
  const env = {
    PATH: process.env.PATH ?? "",
    SERVICE_MODE: "qa",
    SAFE_SCHEDULING_MODE: "true",
    CALENDAR_ADAPTER_ENABLED: "false",
    CALENDAR_IMPORT_COMPLETE: "false",
    READ_ONLY_CALENDAR_ENABLED: "false",
    SCHEDULING_API_TOKEN: "diagnostics-test-token-do-not-log",
  };
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("../src/api.mjs", import.meta.url))],
    { env, encoding: "utf8", timeout: 5_000 },
  );
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;

  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.match(output, /phase: 'database_connection'/);
  assert.match(output, /errorName: 'Error'/);
  assert.match(output, /errorCode: 'UNKNOWN'/);
  assert.doesNotMatch(output, /DATABASE_CONFIGURATION_REQUIRED|diagnostics-test-token-do-not-log/);
});
