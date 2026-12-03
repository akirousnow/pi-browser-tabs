import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_RELAY_HOST } from "@pi-browser-tabs/protocol";
import {
  RelayConfigError,
  ensureRelayConfig,
  normalizeRelayHost,
  writeRelayConfig,
} from "./config.js";

describe("normalizeRelayHost", () => {
  it("maps missing, empty and localhost input to the loopback default", () => {
    expect(normalizeRelayHost()).toBe(DEFAULT_RELAY_HOST);
    expect(normalizeRelayHost("")).toBe(DEFAULT_RELAY_HOST);
    expect(normalizeRelayHost("  LOCALHOST  ")).toBe(DEFAULT_RELAY_HOST);
    expect(normalizeRelayHost(DEFAULT_RELAY_HOST)).toBe(DEFAULT_RELAY_HOST);
  });

  it("rejects every non-loopback bind address", () => {
    for (const host of ["0.0.0.0", "192.168.1.2", "example.com", "::1"]) {
      expect(() => normalizeRelayHost(host)).toThrow(RelayConfigError);
      expect(() => normalizeRelayHost(host)).toThrow(/loopback/);
    }
  });
});

describe("ensureRelayConfig host policy", () => {
  let tmpDir: string | null = null;

  afterEach(() => {
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  function createConfigPath(): string {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-relay-config-"));
    return path.join(tmpDir, "config.json");
  }

  it("refuses to persist a non-loopback host", () => {
    const configPath = createConfigPath();

    expect(() => ensureRelayConfig({ configPath, host: "0.0.0.0" })).toThrow(/loopback/);
    expect(fs.existsSync(configPath)).toBe(false);
  });

  it("rewrites a legacy localhost config to the loopback address", () => {
    const configPath = createConfigPath();
    writeRelayConfig(
      { host: "localhost", port: 19222, token: "legacy-token-1234567890", updatedAt: 0 },
      configPath,
    );

    const config = ensureRelayConfig({ configPath });
    expect(config.host).toBe(DEFAULT_RELAY_HOST);
    expect(JSON.parse(fs.readFileSync(configPath, "utf8")).host).toBe(DEFAULT_RELAY_HOST);
  });

  it("defaults the host when no config exists yet", () => {
    const configPath = createConfigPath();
    expect(ensureRelayConfig({ configPath, token: "fresh-token-1234567890" }).host).toBe(
      DEFAULT_RELAY_HOST,
    );
  });
});
