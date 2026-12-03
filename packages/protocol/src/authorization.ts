import {
  DEFAULT_IDLE_DETACH_MINUTES,
  type AuthorizationPolicy,
  type ErrorCode,
  type TabInfo,
} from "./types.js";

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

/** The slice of `TabInfo` an authorization decision actually reads. */
export type AuthorizableTab = Pick<
  TabInfo,
  "tabId" | "url" | "restricted" | "allowed" | "restrictedReason"
>;

export type TabAuthorizationFailure = {
  ok: false;
  code: Extract<ErrorCode, "TAB_RESTRICTED" | "TAB_NOT_ALLOWED">;
  message: string;
};

export type TabAuthorization = { ok: true } | TabAuthorizationFailure;

/**
 * Whether a tab may be driven right now. Shared by the Relay (authoritative gate before
 * every command) and the Chrome extension (re-check before forwarding), so a navigation
 * into the blocklist or a tightened policy cannot be enforced differently on each side.
 *
 * Order matters: the blocklist always wins, because a page that must never be inspected
 * cannot become inspectable by adding it to the manual allowlist.
 */
export function evaluateTabAuthorization(
  tab: AuthorizableTab,
  policy: Pick<AuthorizationPolicy, "authMode">,
): TabAuthorization {
  if (tab.restricted) {
    return {
      ok: false,
      code: "TAB_RESTRICTED",
      message: `Chrome tab ${tab.tabId} is restricted: ${tab.restrictedReason ?? tab.url}`,
    };
  }
  if (policy.authMode === "manual-allowlist" && !tab.allowed) {
    return {
      ok: false,
      code: "TAB_NOT_ALLOWED",
      message: `Chrome tab ${tab.tabId} is not allowed in manual-allowlist mode; allow it in the Chrome extension popup first`,
    };
  }
  return { ok: true };
}
