import { timingSafeEqual } from "node:crypto";

const REQUIRED_QA_SETTINGS = Object.freeze({
  SERVICE_MODE: "qa",
  SAFE_SCHEDULING_MODE: "true",
  CALENDAR_ADAPTER_ENABLED: "false",
  CALENDAR_IMPORT_COMPLETE: "false",
});

const DATABASE_CONNECTION_MODES = new Set(["external_verified", "render_private"]);

export function assertSafeQAMode(env = process.env) {
  for (const [name, requiredValue] of Object.entries(REQUIRED_QA_SETTINGS)) {
    if (env[name] !== requiredValue) {
      throw new Error("SAFE_QA_CONFIGURATION_REQUIRED");
    }
  }
}

export function assertDatabaseUrl(env = process.env) {
  if (typeof env.DATABASE_URL !== "string" || env.DATABASE_URL.length === 0) {
    throw new Error("DATABASE_CONFIGURATION_REQUIRED");
  }
  return env.DATABASE_URL;
}

export function assertDatabaseConnectionMode(env = process.env) {
  const mode = env.DATABASE_CONNECTION_MODE ?? "external_verified";
  if (!DATABASE_CONNECTION_MODES.has(mode)) {
    throw new Error("DATABASE_CONNECTION_MODE_REQUIRED");
  }
  return mode;
}

export function assertApiToken(env = process.env) {
  if (typeof env.SCHEDULING_API_TOKEN !== "string" || env.SCHEDULING_API_TOKEN.length < 32) {
    throw new Error("API_TOKEN_CONFIGURATION_REQUIRED");
  }
  return env.SCHEDULING_API_TOKEN;
}

export function tokenMatches(expected, authorizationHeader) {
  if (typeof authorizationHeader !== "string") return false;
  const match = /^Bearer ([^\s]+)$/.exec(authorizationHeader);
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const configured = Buffer.from(expected);
  return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}
