import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApiServer } from "../src/api-server.mjs";
import { recoveryTick } from "../src/recovery-worker.mjs";
import { assertSafeQAMode, tokenMatches } from "../src/safe-mode.mjs";
import { createPool } from "../src/db.mjs";

const token = "qa-test-token-".padEnd(40, "x");
const env = {
  SERVICE_MODE: "qa",
  SAFE_SCHEDULING_MODE: "true",
  CALENDAR_ADAPTER_ENABLED: "false",
  CALENDAR_IMPORT_COMPLETE: "false",
  SCHEDULING_API_TOKEN: token,
};
const logger = { info() {}, error() {} };

async function withServer(pool, run) {
  const server = createApiServer({ pool, env, logger });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("QA safe deployment gates", () => {
  it("accepts only the explicit fail-closed QA configuration", () => {
    assert.doesNotThrow(() => assertSafeQAMode(env));
    assert.throws(() => assertSafeQAMode({ ...env, SAFE_SCHEDULING_MODE: "false" }), /SAFE_QA_CONFIGURATION_REQUIRED/);
    assert.throws(() => assertSafeQAMode({ ...env, CALENDAR_ADAPTER_ENABLED: "true" }), /SAFE_QA_CONFIGURATION_REQUIRED/);
    assert.throws(() => assertSafeQAMode({ ...env, CALENDAR_IMPORT_COMPLETE: "true" }), /SAFE_QA_CONFIGURATION_REQUIRED/);
    assert.throws(() => assertSafeQAMode({ ...env, SERVICE_MODE: "production" }), /SAFE_QA_CONFIGURATION_REQUIRED/);
  });

  it("compares bearer tokens without accepting malformed or mismatched values", () => {
    assert.equal(tokenMatches(token, `Bearer ${token}`), true);
    assert.equal(tokenMatches(token, `Bearer ${token}x`), false);
    assert.equal(tokenMatches(token, token), false);
    assert.equal(tokenMatches(token, undefined), false);
  });

  it("requires auth and returns no enabled scheduling capabilities", async () => {
    await withServer({ async query() { return { rows: [{ ok: 1 }] }; } }, async (base) => {
      const denied = await fetch(`${base}/v1/capabilities`);
      assert.equal(denied.status, 401);
      const response = await fetch(`${base}/v1/capabilities`, {
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(response.status, 200);
      const capabilities = await response.json();
      assert.equal(capabilities.booking, false);
      assert.equal(capabilities.rescheduling, false);
      assert.equal(capabilities.cancellation, false);
      assert.equal(capabilities.availability, false);
      assert.equal(capabilities.calendarAdapter, false);
    });
  });

  it("does not accept or mutate appointment requests while unreleased", async () => {
    let queryCount = 0;
    await withServer({ async query() { queryCount += 1; return { rows: [] }; } }, async (base) => {
      const response = await fetch(`${base}/v1/appointments`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ deliberatelyNotLogged: "test-only" }),
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json().then(({ error, retryable }) => ({ error, retryable })), {
        error: "SERVICE_NOT_RELEASED",
        retryable: false,
      });
      assert.equal(queryCount, 0);
    });
  });

  it("reports database-backed health only on successful connection", async () => {
    await withServer({ async query() { return { rows: [{ ok: 1 }] }; } }, async (base) => {
      const response = await fetch(`${base}/healthz`);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).status, "ok");
    });

    await withServer({ async query() { throw new Error("private connection detail"); } }, async (base) => {
      const response = await fetch(`${base}/healthz`);
      assert.equal(response.status, 500);
      const body = await response.text();
      assert.match(body, /INTERNAL_ERROR/);
      assert.doesNotMatch(body, /private connection detail/);
    });
  });

  it("keeps the recovery worker as a database-only no-op in QA safe mode", async () => {
    const queries = [];
    const result = await recoveryTick({
      env,
      pool: { async query(sql) { queries.push(sql); return { rows: [] }; } },
    });
    assert.deepEqual(result, { processed: 0, state: "SAFE_MODE_NOOP" });
    assert.deepEqual(queries, ["SELECT 1"]);
    await assert.rejects(
      recoveryTick({ env: { ...env, SAFE_SCHEDULING_MODE: "false" }, pool: { async query() {} } }),
      /SAFE_QA_CONFIGURATION_REQUIRED/,
    );
  });
});


describe("Render PostgreSQL TLS configuration", () => {
  it("enables TLS and keeps certificate verification enabled for external connections", async () => {
    const pool = createPool({
      DATABASE_URL: "postgresql://qa-test:qa-test@localhost:5432/qa-test?sslmode=require",
    });
    try {
      assert.deepEqual(pool.options.ssl, { rejectUnauthorized: true });
    } finally {
      await pool.end();
    }
  });

  it("uses an explicit Render private-network mode without initiating unverifiable TLS", async () => {
    const pool = createPool({
      DATABASE_URL: "postgresql://qa-test:qa-test@dpg-qa-internal:5432/qa-test",
      DATABASE_CONNECTION_MODE: "render_private",
    });
    try {
      assert.equal(pool.options.ssl, undefined);
    } finally {
      await pool.end();
    }
  });

  it("fails closed for unknown database connection modes", () => {
    assert.throws(
      () => createPool({ DATABASE_URL: "postgresql://qa-test:qa-test@localhost:5432/qa-test", DATABASE_CONNECTION_MODE: "insecure" }),
      /DATABASE_CONNECTION_MODE_REQUIRED/,
    );
  });
});
