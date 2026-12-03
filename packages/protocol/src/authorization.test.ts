import { describe, expect, it } from "vitest";
import {
  RELAY_LOOPBACK_HOSTS,
  evaluateTabAuthorization,
  isLoopbackRelayHost,
  normalizeAuthorizationPolicy,
  type AuthorizableTab,
} from "./authorization.js";
import { DEFAULT_IDLE_DETACH_MINUTES, type AuthorizationPolicy } from "./types.js";

describe("normalizeAuthorizationPolicy", () => {
  it("falls back to safe defaults when fields are missing or malformed", () => {
    const expected: AuthorizationPolicy = {
      authMode: "on-demand",
      blockedDomains: [],
      idleDetachMinutes: DEFAULT_IDLE_DETACH_MINUTES,
    };

    expect(normalizeAuthorizationPolicy(undefined)).toEqual(expected);
    expect(
      normalizeAuthorizationPolicy({
        authMode: "yolo" as never,
        blockedDomains: "bank.example.com" as never,
        idleDetachMinutes: -5,
      }),
    ).toEqual(expected);
  });

  it("keeps explicit policy values and normalizes the blocked domain list", () => {
    expect(
      normalizeAuthorizationPolicy({
        authMode: "manual-allowlist",
        blockedDomains: [" bank.example.com ", "", "   ", "example.org"],
        idleDetachMinutes: 0,
      }),
    ).toEqual({
      authMode: "manual-allowlist",
      blockedDomains: ["bank.example.com", "example.org"],
      idleDetachMinutes: 0,
    });
  });
});

describe("isLoopbackRelayHost", () => {
  it("accepts only the supported loopback literals", () => {
    for (const host of RELAY_LOOPBACK_HOSTS) {
      expect(isLoopbackRelayHost(host)).toBe(true);
    }
    for (const host of ["0.0.0.0", "192.168.1.2", "example.com", "localhost", "", "::1"]) {
      expect(isLoopbackRelayHost(host)).toBe(false);
    }
  });
});

describe("evaluateTabAuthorization", () => {
  const onDemand = normalizeAuthorizationPolicy({ authMode: "on-demand" });
  const manualAllowlist = normalizeAuthorizationPolicy({ authMode: "manual-allowlist" });
  const tab = (overrides: Partial<AuthorizableTab> = {}): AuthorizableTab => ({
    tabId: 42,
    url: "https://example.com/dashboard",
    restricted: false,
    allowed: false,
    ...overrides,
  });

  const cases: Array<{
    name: string;
    tab: AuthorizableTab;
    policy: AuthorizationPolicy;
    expected: { ok: boolean; code?: string };
  }> = [
    {
      name: "on-demand authorizes an unrestricted tab that is not on any allowlist",
      tab: tab({ allowed: false }),
      policy: onDemand,
      expected: { ok: true },
    },
    {
      name: "on-demand still authorizes an explicitly allowed tab",
      tab: tab({ allowed: true }),
      policy: onDemand,
      expected: { ok: true },
    },
    {
      name: "manual-allowlist rejects a tab the user never allowed",
      tab: tab({ allowed: false }),
      policy: manualAllowlist,
      expected: { ok: false, code: "TAB_NOT_ALLOWED" },
    },
    {
      name: "manual-allowlist authorizes a tab the user allowed",
      tab: tab({ allowed: true }),
      policy: manualAllowlist,
      expected: { ok: true },
    },
    {
      name: "the blocklist wins over an explicit allowlist entry",
      tab: tab({ restricted: true, restrictedReason: "Blocked domain (bank.example)", allowed: true }),
      policy: manualAllowlist,
      expected: { ok: false, code: "TAB_RESTRICTED" },
    },
    {
      name: "the blocklist also wins in on-demand mode",
      tab: tab({ restricted: true, allowed: false }),
      policy: onDemand,
      expected: { ok: false, code: "TAB_RESTRICTED" },
    },
  ];

  for (const testCase of cases) {
    it(testCase.name, () => {
      expect(evaluateTabAuthorization(testCase.tab, testCase.policy)).toMatchObject(testCase.expected);
    });
  }

  it("explains a restricted tab with its reason and falls back to the URL", () => {
    expect(
      evaluateTabAuthorization(tab({ restricted: true, restrictedReason: "Browser internal scheme (chrome:)" }), onDemand),
    ).toMatchObject({ message: expect.stringContaining("Browser internal scheme (chrome:)") });
    expect(
      evaluateTabAuthorization(tab({ restricted: true, url: "chrome://extensions" }), onDemand),
    ).toMatchObject({ message: expect.stringContaining("chrome://extensions") });
  });

  it("names the tab and the mode when the manual allowlist rejects it", () => {
    const result = evaluateTabAuthorization(tab({ tabId: 77 }), manualAllowlist);
    expect(result).toMatchObject({ ok: false, code: "TAB_NOT_ALLOWED" });
    if (result.ok) throw new Error("expected the manual allowlist to reject the tab");
    expect(result.message).toContain("77");
    expect(result.message).toContain("manual-allowlist");
  });
});
