import assert from "node:assert/strict";
import { it } from "node:test";
import { classifyStartupError } from "../src/startup-diagnostics.mjs";

function errorWithCode(code, options) {
  const error = new Error("sensitive connection detail", options);
  error.code = code;
  return error;
}

it("classifies allowlisted connection failures without retaining error messages", () => {
  const cases = [
    ["ENOTFOUND", "DNS_RESOLUTION_FAILURE"],
    ["ECONNREFUSED", "TCP_CONNECTION_FAILURE"],
    ["ETIMEDOUT", "CONNECTION_TIMEOUT"],
    ["28P01", "POSTGRES_AUTHENTICATION_FAILURE"],
    ["ERR_TLS_CERT_ALTNAME_INVALID", "TLS_CERTIFICATE_FAILURE"],
    ["08006", "POSTGRES_CONNECTION_ERROR"],
  ];

  for (const [code, errorCategory] of cases) {
    const diagnostic = classifyStartupError(errorWithCode(code));
    assert.deepEqual(diagnostic, { errorName: "Error", errorCode: code, errorCategory });
    assert.equal(JSON.stringify(diagnostic).includes("sensitive connection detail"), false);
  }
});

it("finds an allowlisted code on a nested cause", () => {
  const databaseCause = errorWithCode("28P01");
  const outerError = new Error("outer sensitive detail", { cause: databaseCause });

  assert.deepEqual(classifyStartupError(outerError), {
    errorName: "Error",
    errorCode: "28P01",
    errorCategory: "POSTGRES_AUTHENTICATION_FAILURE",
  });
});

it("does not report unknown codes, messages, or throwing properties", () => {
  const unknown = errorWithCode("password=not-safe");
  const diagnostic = classifyStartupError(unknown);
  assert.deepEqual(diagnostic, { errorName: "Error", errorCode: "UNKNOWN", errorCategory: "UNKNOWN" });

  const hostile = {};
  Object.defineProperty(hostile, "cause", {
    get() {
      throw new Error("do not expose this");
    },
  });
  assert.deepEqual(classifyStartupError(hostile), {
    errorName: "Error",
    errorCode: "UNKNOWN",
    errorCategory: "UNKNOWN",
  });
});
