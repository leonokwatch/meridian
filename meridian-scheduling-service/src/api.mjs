import { createApiServer } from "./api-server.mjs";
import { createPool } from "./db.mjs";
import { assertSafeQAMode } from "./safe-mode.mjs";

const SAFE_ERROR_NAMES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AggregateError",
  "DatabaseError",
  "error",
]);

const SAFE_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "EADDRINUSE",
  "EADDRNOTAVAIL",
  "EACCES",
  "EPERM",
  "ERR_INVALID_ARG_TYPE",
  "ERR_INVALID_URL",
  "ERR_SOCKET_BAD_PORT",
  "08001",
  "08003",
  "08004",
  "08006",
  "08007",
  "08P01",
  "28000",
  "28P01",
  "3D000",
  "57P03",
]);

function safeErrorName(error) {
  try {
    return error instanceof Error && SAFE_ERROR_NAMES.has(error.name) ? error.name : "Error";
  } catch {
    return "Error";
  }
}

function safeErrorCode(error) {
  try {
    const code = error?.code;
    return typeof code === "string" && SAFE_ERROR_CODES.has(code) ? code : "UNKNOWN";
  } catch {
    return "UNKNOWN";
  }
}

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
    console.error("scheduling_api_start_failed", {
      phase,
      errorName: safeErrorName(error),
      errorCode: safeErrorCode(error),
    });
    if (server?.listening) server.close();
    await pool?.end().catch(() => {});
    process.exitCode = 1;
  }
}

await main();
