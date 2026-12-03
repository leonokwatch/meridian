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
