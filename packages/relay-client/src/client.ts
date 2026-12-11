import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import {
  PROTOCOL_VERSION,
  isCapabilityToken,
  type RelayClientEvent,
  type RelayConfigFile,
  type RelayStatus,
  type TabInfo,
} from "@pi-browser-tabs/protocol";
import {
  ensureRelayConfig,
  getDefaultRelayConfigPath,
  rotateRelayToken,
} from "@pi-browser-tabs/relay-server";

export interface RelayAttachSuccess {
  ok: true;
  tab?: TabInfo;
  /** Short-lived per-tab capability token (`cap_`). Never the master relay token. */
  cdpToken: string;
  cdpTokenExpiresAt: number;
  cdpUrl: string;
}

export interface RelayAttachFailure {
  ok: false;
  errorCode: string;
  error: string;
}

export type RelayAttachResponse = RelayAttachSuccess | RelayAttachFailure;

export interface RelayHealthInfo {
  ok: boolean;
  version?: string;
  pid?: number;
  port?: number;
}

export interface RelayClientListeners {
  onStatusChange?: (status: RelayStatus | null, relayReachable: boolean) => void;
  onTabsChange?: (tabs: TabInfo[]) => void;
  onTabRemoved?: (tabId: number) => void;
  onDebuggerDetached?: (tabId: number, reason: string) => void;
}

/**
 * Locate the relay daemon CLI relative to this module.
 *
 * Hosts that ship their own copy of the CLI bundle (the Pi extension copies
 * `relay-cli.mjs` next to its `dist/index.js`) pass `relayCliPath` instead of relying on this.
 */
export function resolveRelayCliPath(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "relay-cli.mjs"),
    path.resolve(here, "../dist/relay-cli.mjs"),
    path.resolve(here, "../../relay-server/dist/cli.bundle.mjs"),
    path.resolve(here, "../../relay-server/dist/cli.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export interface RelayClientOptions {
  configPath?: string;
  listeners?: RelayClientListeners;
  /** Explicit relay CLI entry. When omitted, the CLI is resolved next to this module. */
  relayCliPath?: string;
}

export class RelayClient {
  private config: RelayConfigFile | null = null;
  private readonly configPath: string;
  private tabs: TabInfo[] = [];
  private status: RelayStatus | null = null;
  private relayReachable = false;
  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closed = false;
  private epoch = 0;
  private listeners: RelayClientListeners;
  private readonly relayCliPath: string | null;

  constructor(options?: RelayClientOptions) {
    this.configPath = options?.configPath ?? getDefaultRelayConfigPath();
    this.listeners = options?.listeners ?? {};
    this.relayCliPath = options?.relayCliPath ?? resolveRelayCliPath();
  }

  getConfig(): RelayConfigFile {
    if (!this.config) {
      this.config = ensureRelayConfig({ configPath: this.configPath });
    }
    return this.config;
  }

  getConfigPath(): string {
    return this.configPath;
  }

  getTabs(): TabInfo[] {
    return this.tabs;
  }

  getStatus(): RelayStatus | null {
    return this.status;
  }

  isRelayReachable(): boolean {
    return this.relayReachable;
  }

  getBaseHttpUrl(): string {
    const config = this.getConfig();
    return `http://${config.host}:${config.port}`;
  }

  getActiveTab(): TabInfo | undefined {
    const active = this.tabs.filter((t) => t.active && !t.restricted);
    if (active.length === 0) return undefined;
    active.sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0));
    return active[0];
  }

  async checkHealth(timeoutMs = 800): Promise<RelayHealthInfo> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.getBaseHttpUrl()}/health`, {
        signal: controller.signal,
      });
      if (!res.ok) return { ok: false };
      const body = (await res.json()) as Partial<RelayHealthInfo>;
      return {
        ok: Boolean(body.ok),
        version: typeof body.version === "string" ? body.version : undefined,
        pid: typeof body.pid === "number" ? body.pid : undefined,
        port: typeof body.port === "number" ? body.port : undefined,
      };
    } catch {
      return { ok: false };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Ask a running relay to shut down.
   *
   * `epoch` is the caller's ownership token: a start/restart flow that has already been
   * superseded must never kill the relay a newer flow just brought up, so the guard is
   * re-checked right before the shutdown request leaves this process.
   */
  async shutdownRunningRelay(tokenOverride?: string, epoch?: number): Promise<boolean> {
    const my = epoch ?? this.epoch;
    if (!this.isCurrent(my)) return false;
    const health = await this.checkHealth(600);
    if (!this.isCurrent(my)) return false;
    if (!health.ok) return true;

    const config = this.getConfig();
    const authToken = tokenOverride ?? config.token;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1_500);
      try {
        await fetch(`${this.getBaseHttpUrl()}/api/shutdown`, {
          method: "POST",
          headers: { Authorization: `Bearer ${authToken}` },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fallback: if old relay predates /api/shutdown and we know its PID, terminate it directly.
      const pid = health.pid ?? config.pid;
      if (typeof pid === "number" && pid > 0 && pid !== process.pid) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
          // ignore
        }
      }
    }

    const deadline = Date.now() + 2_500;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 120));
      const next = await this.checkHealth(400);
      if (!next.ok) {
        this.relayReachable = false;
        return true;
      }
    }
    return false;
  }

  async ensureRelayRunning(options?: { autoUpgrade?: boolean }): Promise<boolean> {
    // Ownership token for this flow. Every await below can be overtaken by /browser off
    // followed by /browser on, so a stale flow must neither shut a relay down nor spawn one.
    const my = this.epoch;
    this.config = ensureRelayConfig({ configPath: this.configPath });
    const cliPath = this.relayCliPath;

    const health = await this.checkHealth();
    if (!this.isCurrent(my)) return false;
    if (health.ok) {
      // If a stale relay from an older protocol version is running and we have a bundled CLI, hot-upgrade it!
      if (
        options?.autoUpgrade !== false &&
        cliPath &&
        health.version &&
        health.version !== PROTOCOL_VERSION
      ) {
        await this.shutdownRunningRelay(undefined, my);
        if (!this.isCurrent(my)) return false;
      } else {
        this.relayReachable = true;
        return true;
      }
    }

    if (!cliPath) {
      this.relayReachable = false;
      return false;
    }
    if (!this.isCurrent(my)) return false;

    try {
      const child = spawn(
        process.execPath,
        [cliPath, "--quiet", "--config", this.configPath],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        },
      );
      child.unref();
    } catch {
      this.relayReachable = false;
      return false;
    }

    const deadline = Date.now() + 4_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 150));
      if (!this.isCurrent(my)) return false;
      const probe = await this.checkHealth(600);
      if (probe.ok) {
        this.relayReachable = true;
        return true;
      }
    }

    this.relayReachable = false;
    return false;
  }

  /** A start/restart flow owns the client only while its own epoch is still the newest one. */
  private isCurrent(epoch: number): boolean {
    return !this.closed && this.epoch === epoch;
  }

  async start(): Promise<boolean> {
    const my = ++this.epoch;
    this.closed = false;
    const reachable = await this.ensureRelayRunning({ autoUpgrade: true });
    if (!this.isCurrent(my)) return false;
    if (reachable) {
      await this.refreshTabs().catch(() => {});
      if (!this.isCurrent(my)) return false;
    }
    this.connectEventStream();
    return reachable;
  }

  async restartRelay(): Promise<boolean> {
    const my = ++this.epoch;
    this.closed = false;
    this.closeEventStreamOnly();
    await this.shutdownRunningRelay(undefined, my);
    if (!this.isCurrent(my)) return false;
    const ok = await this.ensureRelayRunning({ autoUpgrade: false });
    if (!this.isCurrent(my)) return false;
    if (ok) {
      await this.refreshTabs().catch(() => {});
      if (!this.isCurrent(my)) return false;
      this.connectEventStream();
    }
    return ok;
  }

  async rotateTokenAndRestart(): Promise<{ config: RelayConfigFile; restarted: boolean }> {
    const oldToken = this.getConfig().token;
    const my = ++this.epoch;
    this.closed = false;
    this.closeEventStreamOnly();
    await this.shutdownRunningRelay(oldToken, my);
    this.config = rotateRelayToken(this.configPath);
    if (!this.isCurrent(my)) {
      return { config: this.config, restarted: false };
    }
    const restarted = await this.ensureRelayRunning({ autoUpgrade: false });
    if (restarted && this.isCurrent(my)) {
      await this.refreshTabs().catch(() => {});
      if (this.isCurrent(my)) {
        this.connectEventStream();
      }
    }
    return { config: this.config, restarted };
  }

  private closeEventStreamOnly(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        socket.close(1000, "Reconnecting");
      } catch {
        // ignore
      }
    }
  }

  connectEventStream(): void {
    if (this.closed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const config = this.getConfig();
    const wsUrl = `ws://${config.host}:${config.port}/api/events?token=${encodeURIComponent(config.token)}`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.on("open", () => {
      if (this.ws !== ws) return;
      this.relayReachable = true;
      this.listeners.onStatusChange?.(this.status, true);
    });

    ws.on("message", (raw) => {
      if (this.ws !== ws) return;
      let event: RelayClientEvent;
      try {
        event = JSON.parse(raw.toString("utf8")) as RelayClientEvent;
      } catch {
        return;
      }

      if (event.type === "status") {
        this.status = event.status;
        this.relayReachable = true;
        this.listeners.onStatusChange?.(this.status, true);
      } else if (event.type === "tabs") {
        this.tabs = event.tabs;
        this.listeners.onTabsChange?.(this.tabs);
      } else if (event.type === "tab.removed") {
        this.listeners.onTabRemoved?.(event.tabId);
      } else if (event.type === "debugger.detached") {
        this.listeners.onDebuggerDetached?.(event.tabId, event.reason);
      }
    });

    ws.on("close", () => {
      if (this.ws === ws) {
        this.ws = null;
        this.relayReachable = false;
        this.listeners.onStatusChange?.(this.status, false);
        this.scheduleReconnect();
      }
    });

    ws.on("error", () => {
      // close event handles reconnect
    });
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closed) {
        void this.ensureRelayRunning({ autoUpgrade: false }).then((ok) => {
          if (ok && !this.closed) {
            this.connectEventStream();
          } else if (!this.closed) {
            this.scheduleReconnect();
          }
        });
      }
    }, 3_000);
    this.reconnectTimer.unref();
  }

  private async apiRequest<T>(method: "GET" | "POST", apiPath: string, body?: unknown): Promise<T> {
    const config = this.getConfig();
    const res = await fetch(`${this.getBaseHttpUrl()}${apiPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.token}`,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const data = (await res.json().catch(() => ({}))) as T & { error?: string; errorCode?: string };
    if (!res.ok) {
      const msg = data.error ?? `HTTP ${res.status}`;
      const code = data.errorCode ?? "HTTP_ERROR";
      throw Object.assign(new Error(msg), { errorCode: code, status: res.status });
    }
    return data;
  }

  async refreshTabs(): Promise<{ tabs: TabInfo[]; status: RelayStatus }> {
    const data = await this.apiRequest<{ tabs: TabInfo[]; status: RelayStatus }>("GET", "/api/tabs");
    this.tabs = data.tabs;
    this.status = data.status;
    this.relayReachable = true;
    this.listeners.onTabsChange?.(this.tabs);
    this.listeners.onStatusChange?.(this.status, true);
    return data;
  }

  async attachTab(tabId: number): Promise<RelayAttachResponse> {
    try {
      const res = await this.apiRequest<Partial<RelayAttachSuccess>>(
        "POST",
        `/api/tabs/${tabId}/attach`,
      );
      // A scoped session is only authorized by the per-tab capability token. Never fall back to
      // the master relay token: a response without one means the relay cannot be trusted here
      // (version mismatch or a broken relay), and the caller must treat the tab as unavailable.
      if (!isCapabilityToken(res.cdpToken)) {
        return {
          ok: false,
          errorCode: "UNAUTHORIZED",
          error:
            "Relay did not return a per-tab capability token; refusing to fall back to the master relay token.",
        };
      }
      return {
        ok: true,
        tab: res.tab,
        cdpToken: res.cdpToken,
        cdpTokenExpiresAt:
          typeof res.cdpTokenExpiresAt === "number" ? res.cdpTokenExpiresAt : 0,
        cdpUrl: typeof res.cdpUrl === "string" ? res.cdpUrl : "",
      };
    } catch (err) {
      const errorCode = (err as { errorCode?: string })?.errorCode ?? "INTERNAL_ERROR";
      const error = err instanceof Error ? err.message : String(err);
      return { ok: false, errorCode, error };
    }
  }

  async detachTab(tabId: number): Promise<boolean> {
    const res = await this.apiRequest<{ ok: boolean; detached: boolean }>(
      "POST",
      `/api/tabs/${tabId}/detach`,
    );
    return Boolean(res.detached);
  }

  async detachAll(): Promise<number[]> {
    const res = await this.apiRequest<{ ok: boolean; detached: number[] }>(
      "POST",
      "/api/tabs/detach-all",
    );
    return res.detached ?? [];
  }

  dispose(): void {
    this.closed = true;
    this.epoch += 1;
    this.closeEventStreamOnly();
    this.tabs = [];
    this.status = null;
    this.relayReachable = false;
  }
}
