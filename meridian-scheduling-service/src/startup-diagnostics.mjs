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

const ERROR_CATEGORIES = new Map([
  ["ENOTFOUND", "DNS_RESOLUTION_FAILURE"],
  ["EAI_AGAIN", "DNS_RESOLUTION_FAILURE"],
  ["ECONNREFUSED", "TCP_CONNECTION_FAILURE"],
  ["ECONNRESET", "TCP_CONNECTION_FAILURE"],
  ["EHOSTUNREACH", "TCP_CONNECTION_FAILURE"],
  ["ENETUNREACH", "TCP_CONNECTION_FAILURE"],
  ["EADDRINUSE", "TCP_CONNECTION_FAILURE"],
  ["EADDRNOTAVAIL", "TCP_CONNECTION_FAILURE"],
  ["EACCES", "TCP_CONNECTION_FAILURE"],
  ["EPERM", "TCP_CONNECTION_FAILURE"],
  ["ETIMEDOUT", "CONNECTION_TIMEOUT"],
  ["ERR_INVALID_ARG_TYPE", "CONNECTION_CONFIGURATION_ERROR"],
  ["ERR_INVALID_URL", "CONNECTION_CONFIGURATION_ERROR"],
  ["ERR_SOCKET_BAD_PORT", "CONNECTION_CONFIGURATION_ERROR"],
  ["08001", "POSTGRES_CONNECTION_ERROR"],
  ["08003", "POSTGRES_CONNECTION_ERROR"],
  ["08004", "POSTGRES_CONNECTION_ERROR"],
  ["08006", "POSTGRES_CONNECTION_ERROR"],
  ["08007", "POSTGRES_CONNECTION_ERROR"],
  ["08P01", "POSTGRES_CONNECTION_ERROR"],
  ["3D000", "POSTGRES_CONNECTION_ERROR"],
  ["57P03", "POSTGRES_CONNECTION_ERROR"],
  ["28000", "POSTGRES_AUTHENTICATION_FAILURE"],
  ["28P01", "POSTGRES_AUTHENTICATION_FAILURE"],
  ["ERR_TLS_CERT_ALTNAME_INVALID", "TLS_CERTIFICATE_FAILURE"],
  ["CERT_HAS_EXPIRED", "TLS_CERTIFICATE_FAILURE"],
  ["DEPTH_ZERO_SELF_SIGNED_CERT", "TLS_CERTIFICATE_FAILURE"],
  ["SELF_SIGNED_CERT_IN_CHAIN", "TLS_CERTIFICATE_FAILURE"],
  ["UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "TLS_CERTIFICATE_FAILURE"],
  ["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "TLS_CERTIFICATE_FAILURE"],
]);

function safeProperty(value, property) {
  try {
    return value?.[property];
  } catch {
    return undefined;
  }
}

function safeErrorName(error) {
  const name = safeProperty(error, "name");
  return typeof name === "string" && SAFE_ERROR_NAMES.has(name) ? name : "Error";
}

function causes(error, maximumDepth = 4) {
  const seen = new Set();
  const errors = [];
  let current = error;

  for (let depth = 0; current && depth < maximumDepth && !seen.has(current); depth += 1) {
    errors.push(current);
    seen.add(current);
    current = safeProperty(current, "cause");
  }
  return errors;
}

export function classifyStartupError(error) {
  const errors = causes(error);
  const codedError = errors.find((candidate) => {
    const code = safeProperty(candidate, "code");
    return typeof code === "string" && ERROR_CATEGORIES.has(code);
  });
  const code = codedError ? safeProperty(codedError, "code") : "UNKNOWN";

  return Object.freeze({
    errorName: safeErrorName(codedError ?? errors[0]),
    errorCode: code,
    errorCategory: ERROR_CATEGORIES.get(code) ?? "UNKNOWN",
  });
}
