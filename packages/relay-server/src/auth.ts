import crypto from "node:crypto";
import type http from "node:http";

export function safeTokenEquals(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function extractBearerToken(req: http.IncomingMessage): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string") {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  const altHeader = req.headers["x-relay-token"];
  if (typeof altHeader === "string" && altHeader.trim()) {
    return altHeader.trim();
  }
  return undefined;
}

export interface AuthValidationResult {
  ok: boolean;
  reason?: string;
}

/**
 * Validate Chrome extension WebSocket connection to `/ext`.
 * Enforces Chrome extension Origin (CSWSH protection) and matching relay token.
 */
export function validateExtensionUpgrade(
  req: http.IncomingMessage,
  url: URL,
  expectedToken: string,
  options?: { allowTestOrigin?: boolean; allowedExtensionId?: string },
): AuthValidationResult {
  const origin = req.headers.origin;
  if (!options?.allowTestOrigin) {
    if (!origin || !origin.startsWith("chrome-extension://")) {
      return { ok: false, reason: "Invalid or missing chrome-extension Origin header" };
    }
    if (options?.allowedExtensionId) {
      const expectedOrigin = `chrome-extension://${options.allowedExtensionId}`;
      if (origin !== expectedOrigin) {
        return { ok: false, reason: "Extension ID mismatch" };
      }
    }
  }

  const token = extractBearerToken(req) ?? url.searchParams.get("token") ?? undefined;
  if (!safeTokenEquals(token, expectedToken)) {
    return { ok: false, reason: "Invalid relay token" };
  }

  return { ok: true };
}

/**
 * Validate CDP WebSocket or HTTP discovery request.
 * Rejects web page origins to block CSWSH attacks while allowing CLI / Node / Rust clients.
 * Accepts either the master relay token or an optional per-tab scoped capability token verifier.
 */
export function validateCdpRequest(
  req: http.IncomingMessage,
  url: URL,
  expectedToken: string,
  pathToken?: string,
  verifyScopedToken?: (provided: string) => boolean,
): AuthValidationResult {
  const origin = req.headers.origin;
  if (origin && !origin.startsWith("chrome-extension://")) {
    return { ok: false, reason: "Cross-origin browser requests are forbidden on CDP endpoints" };
  }

  const token =
    pathToken ?? extractBearerToken(req) ?? url.searchParams.get("token") ?? undefined;
  if (safeTokenEquals(token, expectedToken)) {
    return { ok: true };
  }
  if (token && verifyScopedToken && verifyScopedToken(token)) {
    return { ok: true };
  }

  return { ok: false, reason: "Unauthorized CDP request" };
}

/**
 * Validate local Control HTTP/WS API request (`/api/*`).
 */
export function validateApiRequest(
  req: http.IncomingMessage,
  url: URL,
  expectedToken: string,
): AuthValidationResult {
  const origin = req.headers.origin;
  if (origin && !origin.startsWith("chrome-extension://")) {
    return { ok: false, reason: "Cross-origin browser requests are forbidden on API endpoints" };
  }

  const token = extractBearerToken(req) ?? url.searchParams.get("token") ?? undefined;
  if (!safeTokenEquals(token, expectedToken)) {
    return { ok: false, reason: "Unauthorized API request" };
  }

  return { ok: true };
}
