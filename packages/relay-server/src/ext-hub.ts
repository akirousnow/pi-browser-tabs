import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import type { WebSocket } from "ws";
import {
  CAP_TOKEN_PREFIX,
  DEFAULT_CAP_TOKEN_TTL_MS,
  PROTOCOL_VERSION,
  evaluateTabAuthorization,
  normalizeAuthorizationPolicy,
  type AuthorizationPolicy,
  type CdpTargetInfo,
  type ErrorCode,
  type ExtRpcMethod,
  type ExtToRelayMessage,
  type RelayStatus,
  type RelayToExtMessage,
  type TabInfo,
} from "@pi-browser-tabs/protocol";
import { safeTokenEquals } from "./auth.js";

export class RelayRpcError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "RelayRpcError";
    this.code = code;
  }
}

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (error: RelayRpcError) => void;
  timer: NodeJS.Timeout;
}

export interface DebuggerEventPayload {
  tabId: number;
  sessionId?: string;
  method: string;
  params?: Record<string, unknown>;
}

/**
 * Why a tab stopped being operable. Emitted through `authorizationRevoked` so `CdpRouter`
 * can drop live CDP sessions instead of letting them outlive their authorization.
 *
 * Only the reasons a real revocation can carry belong here: the two failures the shared
 * policy can produce, the lifecycle events that unmount a tab, and grant expiry. A code such
 * as `CDP_ERROR` or `TIMEOUT` never revokes anything, so listing it would be a lie.
 */
export type AuthorizationRevocationReason =
  | Extract<
      ErrorCode,
      | "EXTENSION_DISCONNECTED"
      | "TAB_NOT_FOUND"
      | "DEBUGGER_DETACHED"
      | "TAB_RESTRICTED"
      | "TAB_NOT_ALLOWED"
    >
  | "CAP_EXPIRED";

export interface AuthorizationRevokedPayload {
  tabId: number;
  reason: AuthorizationRevocationReason;
}

export interface ExtHubOptions {
  host: string;
  port: number;
  rpcTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  idleCheckIntervalMs?: number;
  capTokenTtlMs?: number;
}

interface ScopedCapToken {
  token: string;
  expiresAt: number;
}

const FALLBACK_BROWSER_PRODUCT = "Chrome/158.0.0.0";
const FALLBACK_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";

export class ExtHub extends EventEmitter {
  private ws: WebSocket | null = null;
  private extensionId: string | undefined;
  private browserProduct = FALLBACK_BROWSER_PRODUCT;
  private userAgent = FALLBACK_USER_AGENT;
  private policy: AuthorizationPolicy = normalizeAuthorizationPolicy(undefined);

  private readonly tabs = new Map<number, TabInfo>();
  private readonly pendingRpcs = new Map<string, PendingRpc>();
  private readonly pendingAttaches = new Map<number, Promise<CdpTargetInfo>>();
  private readonly lastActivityAt = new Map<number, number>();
  private readonly activeCdpRefs = new Map<number, number>();
  private readonly tabCapTokens = new Map<number, ScopedCapToken>();

  private lastPongAt = 0;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private idleTimer: NodeJS.Timeout | null = null;

  private readonly host: string;
  private port: number;
  private readonly rpcTimeoutMs: number;
  private readonly heartbeatIntervalMs: number;
  private readonly heartbeatTimeoutMs: number;
  private readonly idleCheckIntervalMs: number;
  private readonly capTokenTtlMs: number;

  constructor(options: ExtHubOptions) {
    super();
    this.host = options.host;
    this.port = options.port;
    this.rpcTimeoutMs = options.rpcTimeoutMs ?? 30_000;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 15_000;
    this.heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 35_000;
    this.idleCheckIntervalMs = options.idleCheckIntervalMs ?? 30_000;
    this.capTokenTtlMs = options.capTokenTtlMs ?? DEFAULT_CAP_TOKEN_TTL_MS;

    this.idleTimer = setInterval(() => {
      this.runIdleMaintenance();
    }, this.idleCheckIntervalMs);
    this.idleTimer.unref();
  }

  getBrowserVersionInfo(): { product: string; userAgent: string } {
    return {
      product: this.browserProduct,
      userAgent: this.userAgent,
    };
  }

  /**
   * Issue or slide-renew a short-lived capability token strictly scoped to one tabId.
   * Keeps the master relay token out of LLM context and shell histories while keeping
   * a stable URL across consecutive commands in the same `agent-browser` session.
   */
  issueTabCapToken(tabId: number): { token: string; expiresAt: number } {
    const now = Date.now();
    const existing = this.tabCapTokens.get(tabId);
    if (existing && existing.expiresAt > now) {
      existing.expiresAt = now + this.capTokenTtlMs;
      return { token: existing.token, expiresAt: existing.expiresAt };
    }
    const token = `${CAP_TOKEN_PREFIX}${crypto.randomBytes(18).toString("base64url")}`;
    const expiresAt = now + this.capTokenTtlMs;
    this.tabCapTokens.set(tabId, { token, expiresAt });
    return { token, expiresAt };
  }

  verifyTabCapToken(provided: string, tabId: number): boolean {
    const entry = this.tabCapTokens.get(tabId);
    if (!entry) return false;
    const now = Date.now();
    if (entry.expiresAt <= now) {
      this.tabCapTokens.delete(tabId);
      return false;
    }
    if (!safeTokenEquals(provided, entry.token)) {
      return false;
    }
    entry.expiresAt = now + this.capTokenTtlMs;
    return true;
  }

  /** Current capability token for a tab, dropping the grant if it already expired. */
  getTabCapToken(tabId: number): string | undefined {
    const entry = this.tabCapTokens.get(tabId);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.tabCapTokens.delete(tabId);
      return undefined;
    }
    return entry.token;
  }

  /**
   * Whether the credential a live CDP client presented is still the tab's current grant.
   * A client that handshook with the master relay token has no per-tab grant, so its
   * authorization is decided by the tab's mount state alone.
   */
  isTabCapTokenCurrent(token: string | undefined, tabId: number): boolean {
    if (!token) return true;
    const current = this.getTabCapToken(tabId);
    return current !== undefined && safeTokenEquals(token, current);
  }

  /**
   * Slide the grant expiry after an authorized command, mirroring what the handshake
   * verifier does on reconnect, so only genuinely idle grants expire.
   */
  renewTabCapToken(tabId: number): void {
    const entry = this.tabCapTokens.get(tabId);
    if (entry && entry.expiresAt > Date.now()) {
      entry.expiresAt = Date.now() + this.capTokenTtlMs;
    }
  }

  revokeTabCapToken(tabId: number): void {
    this.tabCapTokens.delete(tabId);
  }

  /**
   * Invalidate every grant for a tab and tell `CdpRouter` to tear down the CDP sessions
   * that were riding on it. Emitting is what makes revocation immediate for open sockets.
   */
  revokeTabAuthorization(tabId: number, reason: AuthorizationRevocationReason): void {
    this.revokeTabCapToken(tabId);
    this.emit("authorizationRevoked", { tabId, reason } satisfies AuthorizationRevokedPayload);
  }

  setBoundPort(port: number): void {
    this.port = port;
  }

  /**
   * Install a new policy and enforce it against what is already mounted: a policy change is
   * a transition, so a tab that used to pass and no longer does loses its grant right away
   * instead of keeping a live CDP session that the new policy forbids.
   */
  private applyPolicy(raw: Partial<AuthorizationPolicy>): void {
    const previous = this.policy;
    this.policy = normalizeAuthorizationPolicy(raw);
    this.emit("statusChanged", this.getStatus());
    this.recheckPolicyTightening(previous);
  }

  /** Reason a tab went from operable to inoperable, or undefined when nothing changed. */
  private authorizationLoss(
    before: { tab: TabInfo; policy: AuthorizationPolicy },
    after: { tab: TabInfo; policy: AuthorizationPolicy },
  ): AuthorizationRevocationReason | undefined {
    // Only the transition matters: an already unauthorized tab has no grant left to revoke.
    if (!evaluateTabAuthorization(before.tab, before.policy).ok) return undefined;
    const next = evaluateTabAuthorization(after.tab, after.policy);
    return next.ok ? undefined : next.code;
  }

  /**
   * Drop the mount and the grant of a tab that is no longer authorized, then ask Chrome to
   * detach so no debugger session survives the revocation. Emitting `authorizationRevoked`
   * is what closes live CDP sockets; the detach is best-effort on top of that.
   */
  private revokeLostAuthorization(
    tabId: number,
    reason: AuthorizationRevocationReason,
    wasMounted: boolean,
  ): void {
    const tab = this.tabs.get(tabId);
    if (tab) tab.attached = false;
    this.lastActivityAt.delete(tabId);
    this.revokeTabAuthorization(tabId, reason);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
    if (!wasMounted || !this.isExtensionConnected()) return;
    void this.detachTab(tabId).catch(() => {
      // Chrome may already have dropped the session; the grant is revoked either way.
    });
  }

  private recheckPolicyTightening(previousPolicy: AuthorizationPolicy): void {
    for (const tab of [...this.tabs.values()]) {
      if (!tab.attached) continue;
      const loss = this.authorizationLoss(
        { tab, policy: previousPolicy },
        { tab, policy: this.policy },
      );
      if (!loss) continue;
      this.revokeLostAuthorization(tab.tabId, loss, true);
    }
  }

  isExtensionConnected(): boolean {
    return this.ws !== null && this.ws.readyState === 1;
  }

  getStatus(): RelayStatus {
    const attachedTabIds: number[] = [];
    for (const tab of this.tabs.values()) {
      if (tab.attached) attachedTabIds.push(tab.tabId);
    }
    return {
      version: PROTOCOL_VERSION,
      host: this.host,
      port: this.port,
      pid: process.pid,
      extensionConnected: this.isExtensionConnected(),
      extensionId: this.extensionId,
      tabCount: this.tabs.size,
      attachedTabIds,
      ...this.policy,
      blockedDomains: [...this.policy.blockedDomains],
    };
  }

  getTabs(): TabInfo[] {
    return [...this.tabs.values()].sort((a, b) => {
      if (a.windowId !== b.windowId) return a.windowId - b.windowId;
      return a.index - b.index;
    });
  }

  getTab(tabId: number): TabInfo | undefined {
    return this.tabs.get(tabId);
  }

  getActiveTab(): TabInfo | undefined {
    const activeTabs = [...this.tabs.values()].filter((t) => t.active);
    if (activeTabs.length === 0) return undefined;
    activeTabs.sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0));
    return activeTabs[0];
  }

  incrementCdpRef(tabId: number): void {
    this.activeCdpRefs.set(tabId, (this.activeCdpRefs.get(tabId) ?? 0) + 1);
    this.touchTabActivity(tabId);
  }

  decrementCdpRef(tabId: number): void {
    const current = this.activeCdpRefs.get(tabId) ?? 0;
    if (current <= 1) {
      this.activeCdpRefs.delete(tabId);
    } else {
      this.activeCdpRefs.set(tabId, current - 1);
    }
    this.touchTabActivity(tabId);
  }

  touchTabActivity(tabId: number): void {
    this.lastActivityAt.set(tabId, Date.now());
  }

  handleExtensionConnection(ws: WebSocket): void {
    // Replace any previous extension socket cleanly.
    if (this.ws && this.ws !== ws) {
      const old = this.ws;
      this.ws = null;
      this.stopHeartbeat();
      try {
        old.close(4001, "Replaced by newer extension connection");
      } catch {
        // ignore
      }
      this.rejectAllPending("EXTENSION_DISCONNECTED", "Chrome extension reconnected");
    }

    this.ws = ws;
    this.lastPongAt = Date.now();
    this.startHeartbeat();

    ws.on("message", (raw) => {
      this.handleRawMessage(raw.toString("utf8"));
    });

    ws.on("close", () => {
      if (this.ws === ws) {
        this.ws = null;
        this.extensionId = undefined;
        this.stopHeartbeat();
        const revokedTabIds = [...this.tabs.keys()];
        this.tabs.clear();
        this.lastActivityAt.clear();
        this.pendingAttaches.clear();
        this.tabCapTokens.clear();
        this.rejectAllPending("EXTENSION_DISCONNECTED", "Chrome extension disconnected");
        for (const tabId of revokedTabIds) {
          this.emit("authorizationRevoked", {
            tabId,
            reason: "EXTENSION_DISCONNECTED",
          } satisfies AuthorizationRevokedPayload);
        }
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
      }
    });

    ws.on("error", () => {
      // close event handles cleanup
    });

    this.emit("statusChanged", this.getStatus());
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== 1) return;
      if (Date.now() - this.lastPongAt > this.heartbeatTimeoutMs) {
        try {
          this.ws.terminate();
        } catch {
          // ignore
        }
        return;
      }
      this.sendToExt({ type: "ping", ts: Date.now() });
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref();
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private sendToExt(msg: RelayToExtMessage): void {
    if (!this.ws || this.ws.readyState !== 1) {
      throw new RelayRpcError("EXTENSION_DISCONNECTED", "Chrome extension is not connected");
    }
    this.ws.send(JSON.stringify(msg));
  }

  private handleRawMessage(raw: string): void {
    let msg: ExtToRelayMessage;
    try {
      msg = JSON.parse(raw) as ExtToRelayMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case "pong": {
        this.lastPongAt = Date.now();
        break;
      }
      case "hello": {
        this.lastPongAt = Date.now();
        this.extensionId = msg.extensionId;
        if (msg.browserProduct) {
          this.browserProduct = msg.browserProduct;
        }
        if (msg.userAgent) {
          this.userAgent = msg.userAgent;
        }
        this.applyPolicy(msg);
        break;
      }
      case "settings.updated": {
        this.applyPolicy(msg);
        break;
      }
      case "tabs.sync": {
        // A settings change arrives as a full sync with freshly computed restriction flags,
        // so this is where a tightened blocklist actually reaches the relay. Compare with
        // the previous snapshot before replacing it, then revoke what lost its grant.
        const losses: Array<{
          tabId: number;
          reason: AuthorizationRevocationReason;
          wasMounted: boolean;
        }> = [];
        for (const tab of msg.tabs) {
          const prev = this.tabs.get(tab.tabId);
          if (!prev) continue;
          const reason = this.authorizationLoss(
            { tab: prev, policy: this.policy },
            { tab, policy: this.policy },
          );
          if (reason) {
            losses.push({ tabId: tab.tabId, reason, wasMounted: prev.attached });
          }
        }

        this.tabs.clear();
        for (const tab of msg.tabs) {
          const current = evaluateTabAuthorization(tab, this.policy).ok
            ? tab
            : { ...tab, attached: false };
          this.tabs.set(current.tabId, current);
          if (current.attached && !this.lastActivityAt.has(current.tabId)) {
            this.lastActivityAt.set(current.tabId, Date.now());
          }
        }
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
        for (const loss of losses) {
          this.revokeLostAuthorization(loss.tabId, loss.reason, loss.wasMounted);
        }
        break;
      }
      case "tab.updated": {
        const prev = this.tabs.get(msg.tab.tabId);
        const merged: TabInfo = {
          ...msg.tab,
          openerTabId: msg.tab.openerTabId ?? prev?.openerTabId,
          lastActiveAt: msg.tab.active ? Date.now() : prev?.lastActiveAt,
        };
        // A navigation can move the page onto the blocklist (or off the manual allowlist).
        // Authorization is re-evaluated on every update, not only at mount time.
        const loss = prev
          ? this.authorizationLoss(
              { tab: prev, policy: this.policy },
              { tab: merged, policy: this.policy },
            )
          : undefined;
        const wasMounted = prev?.attached ?? false;
        if (!evaluateTabAuthorization(merged, this.policy).ok) {
          merged.attached = false;
        }
        this.tabs.set(merged.tabId, merged);
        if (!prev) {
          this.emit("tabCreated", merged);
        }
        this.emit("tabUpdated", merged);
        if (loss) {
          this.revokeLostAuthorization(merged.tabId, loss, wasMounted);
          break;
        }
        this.emit("tabsChanged", this.getTabs());
        if (prev?.attached !== merged.attached) {
          this.emit("statusChanged", this.getStatus());
        }
        break;
      }
      case "tab.removed": {
        const existed = this.tabs.delete(msg.tabId);
        this.lastActivityAt.delete(msg.tabId);
        this.pendingAttaches.delete(msg.tabId);
        this.tabCapTokens.delete(msg.tabId);
        if (existed) {
          this.emit("tabRemoved", msg.tabId);
          // Closed tab: nothing may keep driving it, and its grant is gone for good.
          this.revokeTabAuthorization(msg.tabId, "TAB_NOT_FOUND");
          this.emit("tabsChanged", this.getTabs());
          this.emit("statusChanged", this.getStatus());
        }
        break;
      }
      case "tab.activated": {
        const now = Date.now();
        for (const tab of this.tabs.values()) {
          if (tab.windowId === msg.windowId) {
            tab.active = tab.tabId === msg.tabId;
            if (tab.active) {
              tab.lastActiveAt = now;
            }
          }
        }
        this.emit("tabsChanged", this.getTabs());
        break;
      }
      case "debugger.event": {
        this.touchTabActivity(msg.tabId);
        this.emit("debuggerEvent", {
          tabId: msg.tabId,
          sessionId: msg.sessionId,
          method: msg.method,
          params: msg.params,
        } satisfies DebuggerEventPayload);
        break;
      }
      case "debugger.detached": {
        const tab = this.tabs.get(msg.tabId);
        if (tab) {
          tab.attached = false;
        }
        this.lastActivityAt.delete(msg.tabId);
        this.revokeTabAuthorization(msg.tabId, "DEBUGGER_DETACHED");
        this.emit("debuggerDetached", { tabId: msg.tabId, reason: msg.reason });
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
        break;
      }
      case "rpc.response": {
        const pending = this.pendingRpcs.get(msg.id);
        if (!pending) break;
        clearTimeout(pending.timer);
        this.pendingRpcs.delete(msg.id);
        if (msg.ok) {
          pending.resolve(msg.result);
        } else {
          pending.reject(new RelayRpcError(msg.errorCode, msg.errorMessage));
        }
        break;
      }
    }
  }

  private rejectAllPending(code: ErrorCode, message: string): void {
    for (const [id, pending] of this.pendingRpcs) {
      clearTimeout(pending.timer);
      pending.reject(new RelayRpcError(code, message));
      this.pendingRpcs.delete(id);
    }
  }

  callExt<T = unknown>(
    method: ExtRpcMethod,
    params?: Record<string, unknown>,
    timeoutMs = this.rpcTimeoutMs,
  ): Promise<T> {
    if (!this.isExtensionConnected()) {
      return Promise.reject(
        new RelayRpcError("EXTENSION_DISCONNECTED", "Chrome extension is not connected to relay"),
      );
    }

    const id = crypto.randomUUID();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(id);
        reject(new RelayRpcError("TIMEOUT", `Extension RPC timed out: ${method}`));
      }, timeoutMs);
      timer.unref();

      this.pendingRpcs.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });

      try {
        this.sendToExt({ type: "rpc.request", id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this.pendingRpcs.delete(id);
        reject(
          err instanceof RelayRpcError
            ? err
            : new RelayRpcError("INTERNAL_ERROR", String(err)),
        );
      }
    });
  }

  /**
   * Single source of truth for "may this tab be driven right now": it exists, it is not
   * restricted, and it passes the manual allowlist. Every CDP command and every mount goes
   * through this, so policy drift cannot happen in two places.
   */
  assertTabOperable(tabId: number): TabInfo {
    const tab = this.tabs.get(tabId);
    if (!tab) {
      throw new RelayRpcError("TAB_NOT_FOUND", `Chrome tab ${tabId} not found or already closed`);
    }
    // The decision itself lives in the shared policy so the Relay and the Chrome extension
    // cannot drift apart; this method only maps the failure onto the Relay's error channel.
    const authorization = evaluateTabAuthorization(tab, this.policy);
    if (!authorization.ok) {
      throw new RelayRpcError(authorization.code, authorization.message);
    }
    return tab;
  }

  async ensureAttached(tabId: number): Promise<CdpTargetInfo> {
    const tab = this.assertTabOperable(tabId);
    this.touchTabActivity(tabId);

    if (tab.attached) {
      return toCdpTargetInfo(tab);
    }

    const inflight = this.pendingAttaches.get(tabId);
    if (inflight) {
      return inflight;
    }

    const promise = (async () => {
      try {
        const res = await this.callExt<{ tabId: number; targetInfo: CdpTargetInfo }>(
          "debugger.attach",
          { tabId },
        );
        const updated = this.tabs.get(tabId);
        if (updated) {
          updated.attached = true;
        }
        this.touchTabActivity(tabId);
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
        return res.targetInfo;
      } finally {
        this.pendingAttaches.delete(tabId);
      }
    })();

    this.pendingAttaches.set(tabId, promise);
    return promise;
  }

  async detachTab(tabId: number): Promise<boolean> {
    if (!this.isExtensionConnected()) return false;
    const res = await this.callExt<{ detached: boolean }>("debugger.detach", { tabId });
    this.markTabDetached(tabId, "DEBUGGER_DETACHED");
    return res.detached;
  }

  /** Clear mount state, revoke the grant and notify live CDP clients in one place. */
  private markTabDetached(tabId: number, reason: AuthorizationRevocationReason): void {
    const tab = this.tabs.get(tabId);
    if (tab) {
      tab.attached = false;
    }
    this.lastActivityAt.delete(tabId);
    this.revokeTabAuthorization(tabId, reason);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
  }

  async detachAll(): Promise<number[]> {
    const detached: number[] = [];
    for (const tab of this.tabs.values()) {
      if (tab.attached) {
        try {
          await this.detachTab(tab.tabId);
          detached.push(tab.tabId);
        } catch {
          // continue detaching others
        }
      }
    }
    return detached;
  }

  async sendCdpCommand(
    tabId: number,
    method: string,
    params?: Record<string, unknown>,
    sessionId?: string,
  ): Promise<unknown> {
    this.touchTabActivity(tabId);
    try {
      return await this.callExt("debugger.sendCommand", {
        tabId,
        sessionId,
        method,
        params,
      });
    } catch (err) {
      // Chrome drops debugger sessions without always firing onDetach, so the extension's
      // failure report is the only reliable signal that our cached mount is gone. Without
      // this the tab stays "attached" forever and every later attach is a no-op.
      if (err instanceof RelayRpcError && err.code === "DEBUGGER_DETACHED") {
        this.markTabDetached(tabId, "DEBUGGER_DETACHED");
      }
      throw err;
    }
  }

  async createTab(url?: string, active = false): Promise<TabInfo> {
    const tab = await this.callExt<TabInfo>("tab.create", { url, active });
    this.tabs.set(tab.tabId, tab);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
    return tab;
  }

  async activateTab(tabId: number): Promise<TabInfo> {
    const tab = await this.callExt<TabInfo>("tab.activate", { tabId });
    this.tabs.set(tab.tabId, tab);
    this.emit("tabsChanged", this.getTabs());
    return tab;
  }

  async closeTab(tabId: number): Promise<boolean> {
    const res = await this.callExt<{ closed: boolean }>("tab.close", { tabId });
    this.tabs.delete(tabId);
    this.lastActivityAt.delete(tabId);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
    return res.closed;
  }

  private runIdleMaintenance(): void {
    this.reapExpiredCapGrants();
    void this.reapIdleAttachedTabs();
  }

  /**
   * Idle timer pass: an expired grant is a full revocation, not just a deleted token. The
   * mount has to go with it, otherwise `POST /attach` would see `attached: true` and reuse
   * the still-open `chrome.debugger` session instead of mounting the tab again.
   */
  private reapExpiredCapGrants(): void {
    const now = Date.now();
    for (const [tabId, entry] of [...this.tabCapTokens]) {
      if (entry.expiresAt > now) continue;
      const wasMounted = this.tabs.get(tabId)?.attached ?? false;
      this.revokeLostAuthorization(tabId, "CAP_EXPIRED", wasMounted);
    }
  }

  private async reapIdleAttachedTabs(): Promise<void> {
    if (!this.isExtensionConnected() || this.policy.idleDetachMinutes <= 0) {
      return;
    }
    const maxIdleMs = this.policy.idleDetachMinutes * 60_000;
    const now = Date.now();
    for (const tab of this.tabs.values()) {
      if (!tab.attached) continue;
      if ((this.activeCdpRefs.get(tab.tabId) ?? 0) > 0) continue;
      const last = this.lastActivityAt.get(tab.tabId) ?? 0;
      if (now - last >= maxIdleMs) {
        try {
          await this.detachTab(tab.tabId);
        } catch {
          // ignore transient detach errors
        }
      }
    }
  }

  dispose(): void {
    this.stopHeartbeat();
    if (this.idleTimer) {
      clearInterval(this.idleTimer);
      this.idleTimer = null;
    }
    this.rejectAllPending("EXTENSION_DISCONNECTED", "Relay server shutting down");
    if (this.ws) {
      try {
        this.ws.close(1001, "Relay shutting down");
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export function toTargetId(tabId: number): string {
  return `tab-${tabId}`;
}

export function parseTargetId(targetId: string | undefined): number | null {
  if (!targetId) return null;
  const match = targetId.match(/^(?:tab-)?(\d+)$/);
  if (!match?.[1]) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function toCdpTargetInfo(tab: TabInfo): CdpTargetInfo {
  return {
    targetId: toTargetId(tab.tabId),
    type: "page",
    title: tab.title || "",
    url: tab.url || "about:blank",
    attached: tab.attached,
    canAccessOpener: false,
  };
}
