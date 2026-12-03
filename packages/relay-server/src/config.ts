import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_RELAY_HOST,
  DEFAULT_RELAY_PORT,
  RELAY_LOOPBACK_HOSTS,
  isLoopbackRelayHost,
  type RelayConfigFile,
} from "@pi-browser-tabs/protocol";

export class RelayConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RelayConfigError";
  }
}

/**
 * Resolve the Relay bind address to a supported loopback literal.
 *
 * The Relay bridges the user's real browser and exposes an unauthenticated `/health` probe,
 * so it must never listen on a routable interface. Anything but loopback is a config error.
 */
export function normalizeRelayHost(input?: string): string {
  const raw = (input ?? "").trim().toLowerCase();
  if (!raw) {
    return DEFAULT_RELAY_HOST;
  }
  // `localhost` is the only alias we accept, mapped explicitly to avoid DNS ambiguity.
  const host = raw === "localhost" ? DEFAULT_RELAY_HOST : raw;
  if (!isLoopbackRelayHost(host)) {
    throw new RelayConfigError(
      `Relay host must be a loopback address (${RELAY_LOOPBACK_HOSTS.join(", ")}); refusing to use "${input}"`,
    );
  }
  return host;
}

export function getDefaultRelayConfigDir(): string {
  const override = process.env.PI_BROWSER_RELAY_DIR?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(os.homedir(), ".pi", "browser-relay");
}

export function getDefaultRelayConfigPath(): string {
  return path.join(getDefaultRelayConfigDir(), "config.json");
}

export function generateAuthToken(): string {
  // 24 bytes -> 32 URL-safe base64url chars ([A-Za-z0-9_-]), zero shell-escaping characters.
  return crypto.randomBytes(24).toString("base64url");
}

export function readRelayConfig(configPath = getDefaultRelayConfigPath()): RelayConfigFile | null {
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<RelayConfigFile>;
    if (
      typeof parsed.token === "string" &&
      parsed.token.length >= 16 &&
      typeof parsed.port === "number" &&
      Number.isInteger(parsed.port) &&
      parsed.port >= 0 &&
      parsed.port <= 65535
    ) {
      return {
        host: typeof parsed.host === "string" && parsed.host ? parsed.host : DEFAULT_RELAY_HOST,
        port: parsed.port,
        token: parsed.token,
        pid: typeof parsed.pid === "number" ? parsed.pid : undefined,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeRelayConfig(
  config: RelayConfigFile,
  configPath = getDefaultRelayConfigPath(),
): void {
  const dir = path.dirname(configPath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tempPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(config, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  fs.renameSync(tempPath, configPath);
  try {
    fs.chmodSync(configPath, 0o600);
  } catch {
    // Windows chmod is best-effort
  }
}

export function ensureRelayConfig(options?: {
  configPath?: string;
  port?: number;
  host?: string;
  token?: string;
}): RelayConfigFile {
  const configPath = options?.configPath ?? getDefaultRelayConfigPath();
  const existing = readRelayConfig(configPath);
  const envPort = process.env.PI_BROWSER_RELAY_PORT
    ? Number.parseInt(process.env.PI_BROWSER_RELAY_PORT, 10)
    : undefined;
  const envToken = process.env.PI_BROWSER_RELAY_TOKEN?.trim();

  const next: RelayConfigFile = {
    host: normalizeRelayHost(options?.host ?? existing?.host),
    port:
      options?.port ??
      (envPort && Number.isInteger(envPort) ? envPort : undefined) ??
      existing?.port ??
      DEFAULT_RELAY_PORT,
    token: options?.token ?? envToken ?? existing?.token ?? generateAuthToken(),
    pid: existing?.pid,
    updatedAt: Date.now(),
  };

  if (
    !existing ||
    existing.host !== next.host ||
    existing.port !== next.port ||
    existing.token !== next.token
  ) {
    writeRelayConfig(next, configPath);
  }

  return next;
}

export function rotateRelayToken(configPath = getDefaultRelayConfigPath()): RelayConfigFile {
  const existing = ensureRelayConfig({ configPath });
  const rotated: RelayConfigFile = {
    ...existing,
    token: generateAuthToken(),
    updatedAt: Date.now(),
  };
  writeRelayConfig(rotated, configPath);
  return rotated;
}
