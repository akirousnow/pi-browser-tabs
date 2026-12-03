import { DEFAULT_IDLE_DETACH_MINUTES, type AuthorizationPolicy } from "./types.js";

/**
 * Hosts the local Relay is willing to bind.
 *
 * IPv6 loopback (`::1`) is intentionally absent: every client URL in this repo is built as
 * `ws://${host}:${port}` without IPv6 brackets, so binding `::1` would hand clients URLs
 * that cannot be parsed. Add it together with bracket-aware URL building if IPv6 is needed.
 */
export const RELAY_LOOPBACK_HOSTS = ["127.0.0.1"] as const;

export function isLoopbackRelayHost(host: string): boolean {
  return (RELAY_LOOPBACK_HOSTS as readonly string[]).includes(host);
}

/** Prefix of the short-lived per-tab capability token issued by the Relay. */
export const CAP_TOKEN_PREFIX = "cap_";

export function isCapabilityToken(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(CAP_TOKEN_PREFIX);
}

/**
 * Single normalization path for the authorization policy fields shared by the extension
 * handshake (`hello`), settings updates (`settings.updated`), `RelayStatus` and the
 * extension's persisted settings.
 */
export function normalizeAuthorizationPolicy(
  raw: Partial<AuthorizationPolicy> | undefined,
): AuthorizationPolicy {
  return {
    authMode: raw?.authMode === "manual-allowlist" ? "manual-allowlist" : "on-demand",
    blockedDomains: Array.isArray(raw?.blockedDomains)
      ? raw.blockedDomains.map((domain) => String(domain).trim()).filter(Boolean)
      : [],
    idleDetachMinutes:
      typeof raw?.idleDetachMinutes === "number" && raw.idleDetachMinutes >= 0
        ? raw.idleDetachMinutes
        : DEFAULT_IDLE_DETACH_MINUTES,
  };
}
