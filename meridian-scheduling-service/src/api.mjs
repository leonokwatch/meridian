import { createApiServer } from "./api-server.mjs";
import { createPool } from "./db.mjs";
import { assertSafeQAMode } from "./safe-mode.mjs";
import { classifyStartupError } from "./startup-diagnostics.mjs";

async function main() {
  let pool;
  let server;
  let phase = "qa_configuration_validation";
  try {
    assertSafeQAMode();

    phase = "database_pool_initialization";
    pool = createPool();

    phase = "database_connection";
    await pool.query("SELECT 1");

    phase = "api_server_initialization";
    server = createApiServer({ pool });

    phase = "port_validation";
    const port = Number(process.env.PORT ?? 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("INVALID_PORT_CONFIGURATION");
    }

    phase = "server_listen";
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "0.0.0.0", resolve);
    });
    console.info("scheduling_api_started", { mode: "qa-safe" });

    const shutdown = () => {
      server.close(() => {
        pool.end().finally(() => process.exit(0));
      });
    };
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
  } catch (error) {
    const diagnostic = classifyStartupError(error);
    console.error("scheduling_api_start_failed", {
      phase,
      ...diagnostic,
    });
    if (server?.listening) server.close();
    await pool?.end().catch(() => {});
    process.exitCode = 1;
  }
}

await main();
