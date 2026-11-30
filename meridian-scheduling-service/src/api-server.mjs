import { randomUUID } from "node:crypto";
import http from "node:http";
import { assertApiToken, assertSafeQAMode, tokenMatches } from "./safe-mode.mjs";

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

export function createApiServer({ pool, env = process.env, logger = console }) {
  assertSafeQAMode(env);
  const apiToken = assertApiToken(env);

  return http.createServer(async (request, response) => {
    const requestId = randomUUID();
    const startedAt = Date.now();
    const url = new URL(request.url ?? "/", "http://localhost");
    let statusCode = 500;
    const finish = (status, body) => {
      statusCode = status;
      sendJson(response, status, { requestId, ...body });
    };

    try {
      if (url.pathname === "/healthz" && request.method === "GET") {
        await pool.query("SELECT 1");
        finish(200, { status: "ok", mode: "qa-safe" });
        return;
      }

      if (!tokenMatches(apiToken, request.headers.authorization)) {
        request.resume();
        finish(401, { error: "UNAUTHORIZED" });
        return;
      }

      if (url.pathname === "/v1/capabilities" && request.method === "GET") {
        finish(200, {
          mode: "qa-safe",
          availability: false,
          booking: false,
          rescheduling: false,
          cancellation: false,
          calendarAdapter: false,
          reason: "QA_SCOPE_AND_RELEASE_GATES_INCOMPLETE",
        });
        return;
      }

      const recognized =
        url.pathname === "/v1/availability" ||
        url.pathname === "/v1/appointments" ||
        /^\/v1\/appointments\/[0-9a-f-]{36}(?:\/cancel)?$/i.test(url.pathname) ||
        /^\/v1\/operations\/[0-9a-f-]{36}$/i.test(url.pathname);

      if (recognized) {
        request.resume();
        finish(503, { error: "SERVICE_NOT_RELEASED", retryable: false });
        return;
      }

      request.resume();
      finish(404, { error: "NOT_FOUND" });
    } catch {
      if (!response.headersSent) {
        finish(500, { error: "INTERNAL_ERROR" });
      } else if (!response.writableEnded) {
        response.destroy();
      }
      logger.error?.("scheduling_api_request_failed", { requestId });
    } finally {
      logger.info?.("scheduling_api_request", {
        requestId,
        method: request.method,
        route: url.pathname === "/healthz" ? "/healthz" : url.pathname.startsWith("/v1/") ? "/v1/*" : "other",
        statusCode,
        durationMs: Date.now() - startedAt,
      });
    }
  });
}
