import { describe, expect, it } from "vitest";
import {
  RELAY_LOOPBACK_HOSTS,
  isLoopbackRelayHost,
  normalizeAuthorizationPolicy,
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
