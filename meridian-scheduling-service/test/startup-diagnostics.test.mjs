import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

const API_ENTRYPOINT = fileURLToPath(new URL("../src/api.mjs", import.meta.url));
const API_TOKEN = "diagnostics-test-token-do-not-log";
const CONNECTION_STRING =
  "postgresql://startup_test_user:startup_test_password@127.0.0.1:1/startup_test_db?application_name=startup-test-connection-token";

function runStartup(databaseUrl) {
  const env = {
    PATH: process.env.PATH ?? "",
    SERVICE_MODE: "qa",
    SAFE_SCHEDULING_MODE: "true",
    CALENDAR_ADAPTER_ENABLED: "false",
    CALENDAR_IMPORT_COMPLETE: "false",
    READ_ONLY_CALENDAR_ENABLED: "false",
    SCHEDULING_API_TOKEN: API_TOKEN,
  };
  if (databaseUrl) env.DATABASE_URL = databaseUrl;

  const result = spawnSync(process.execPath, [API_ENTRYPOINT], {
    env,
    encoding: "utf8",
    timeout: 5_000,
  });
  return { result, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function assertSanitizedOutput(output, forbiddenValues = []) {
  for (const value of [API_TOKEN, ...forbiddenValues]) {
    assert.equal(output.includes(value), false, `startup output exposed a sensitive value`);
  }
  assert.doesNotMatch(output, /postgres(?:ql)?:\/\/|password=|token=/i);
  assert.doesNotMatch(output, /DATABASE_CONFIGURATION_REQUIRED|connect ECONNREFUSED|Error:|\n\s+at\s/);
}

it("classifies a missing DATABASE_URL as database pool initialization and sanitizes output", () => {
  const { result, output } = runStartup();

  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.match(output, /phase: 'database_pool_initialization'/);
  assert.match(output, /errorName: 'Error'/);
  assert.match(output, /errorCode: 'UNKNOWN'/);
  assertSanitizedOutput(output);
});

it("classifies an unreachable PostgreSQL endpoint as a database connection failure and sanitizes output", () => {
  const { result, output } = runStartup(CONNECTION_STRING);

  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.match(output, /phase: 'database_connection'/);
  assert.match(output, /errorName: 'Error'/);
  // Sandboxed environments may deny loopback sockets (EPERM) before a refused
  // connection can be observed; both codes are intentionally allowlisted.
  assert.match(output, /errorCode: '(?:ECONNREFUSED|EPERM)'/);
  assert.match(output, /errorCategory: 'TCP_CONNECTION_FAILURE'/);
  assertSanitizedOutput(output, [
    CONNECTION_STRING,
    "startup_test_user",
    "startup_test_password",
    "127.0.0.1:1",
    "startup_test_db",
    "startup-test-connection-token",
  ]);
});
