import { createApiServer } from "./api-server.mjs";
import { createPool } from "./db.mjs";
import { assertSafeQAMode } from "./safe-mode.mjs";

async function main() {
  assertSafeQAMode();
  const pool = createPool();
  let server;
  try {
    await pool.query("SELECT 1");
    server = createApiServer({ pool });
    const port = Number(process.env.PORT ?? 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("INVALID_PORT_CONFIGURATION");
    }
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "0.0.0.0", resolve);
    });
    console.info("scheduling_api_started", { port, mode: "qa-safe" });

    const shutdown = () => {
      server.close(() => {
        pool.end().finally(() => process.exit(0));
      });
    };
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
  } catch {
    console.error("scheduling_api_start_failed");
    if (server?.listening) server.close();
    await pool.end().catch(() => {});
    process.exitCode = 1;
  }
}

await main();
