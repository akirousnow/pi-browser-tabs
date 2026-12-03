import crypto from "node:crypto";
import type { WebSocket } from "ws";
import type { CdpTargetInfo, TabInfo } from "@pi-browser-tabs/protocol";
import {
  type AuthorizationRevocationReason,
  type AuthorizationRevokedPayload,
  type DebuggerEventPayload,
  type ExtHub,
  RelayRpcError,
  parseTargetId,
  toCdpTargetInfo,
  toTargetId,
} from "./ext-hub.js";

/**
 * `grantToken` is the capability token that authorized the handshake. A master-token
 * handshake leaves it undefined, so the tab's mount state alone decides its validity.
 */
export type CdpClientScope =
  | { kind: "tab"; primaryTabId: number; allowedTabIds: Set<number>; grantToken?: string }
  | { kind: "all"; grantToken?: string };

/**
 * Why a live CDP socket is closed with 4403. A superset of the revocation events: a grant that
 * is merely no longer current closes the socket without emitting a revocation for the tab.
 */
type AuthorizationCloseReason = AuthorizationRevocationReason | "UNAUTHORIZED";

interface CdpRequestMessage {
  id: number;
  method: string;
  params?: Record<string, unknown>;
  sessionId?: string;
}

interface SessionRoute {
  tabId: number;
  childSessionId?: string;
}

interface CdpClientState {
  id: string;
  ws: WebSocket;
  scope: CdpClientScope;
  discoverTargets: boolean;
  autoAttach: boolean;
  directPageMode: boolean;
  /** tabId -> synthetic root sessionId assigned to this client */
  rootSessionsByTab: Map<number, string>;
  /** clientSessionId -> { tabId, childSessionId? } */
  sessionRoutes: Map<string, SessionRoute>;
  /** `${tabId}:${extChildSessionId}` -> clientSessionId */
  childReverseMap: Map<string, string>;
  /** tabs for which we incremented extHub CDP refcount */
  heldTabRefs: Set<number>;
  /** tabId -> signature of the last announced TargetInfo, so a target is announced once */
  announcedTargets: Map<number, string>;
}

export class CdpRouter {
  private readonly clients = new Set<CdpClientState>();
  private readonly extHub: ExtHub;

  constructor(extHub: ExtHub) {
    this.extHub = extHub;

    extHub.on("debuggerEvent", (payload: DebuggerEventPayload) => {
      this.handleExtensionDebuggerEvent(payload);
    });

    extHub.on("debuggerDetached", ({ tabId, reason }: { tabId: number; reason: string }) => {
      this.handleExtensionDebuggerDetached(tabId, reason);
    });

    extHub.on("tabCreated", (tab: TabInfo) => {
      this.handleTabCreated(tab);
    });

    extHub.on("tabUpdated", (tab: TabInfo) => {
      this.handleTabUpdated(tab);
    });

    extHub.on("tabRemoved", (tabId: number) => {
      this.handleTabRemoved(tabId);
    });

    extHub.on("authorizationRevoked", (payload: AuthorizationRevokedPayload) => {
      this.handleAuthorizationRevoked(payload.tabId, payload.reason);
    });
  }

  handleConnection(ws: WebSocket, scope: CdpClientScope): void {
    const client: CdpClientState = {
      id: crypto.randomBytes(4).toString("hex"),
      ws,
      scope,
      discoverTargets: false,
      autoAttach: false,
      directPageMode: false,
      rootSessionsByTab: new Map(),
      sessionRoutes: new Map(),
      childReverseMap: new Map(),
      heldTabRefs: new Set(),
      announcedTargets: new Map(),
    };

    this.clients.add(client);

    ws.on("message", (raw) => {
      void this.handleClientMessage(client, raw.toString("utf8"));
    });

    ws.on("close", () => {
      this.cleanupClient(client);
    });

    ws.on("error", () => {
      this.cleanupClient(client);
    });
  }

  private cleanupClient(client: CdpClientState): void {
    if (!this.clients.delete(client)) return;
    for (const tabId of client.heldTabRefs) {
      this.extHub.decrementCdpRef(tabId);
    }
    client.heldTabRefs.clear();
    client.rootSessionsByTab.clear();
    client.sessionRoutes.clear();
    client.childReverseMap.clear();
    client.announcedTargets.clear();
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  private sendResult(ws: WebSocket, id: number, result: unknown, sessionId?: string): void {
    const msg: Record<string, unknown> = { id, result: result ?? {} };
    if (sessionId) msg.sessionId = sessionId;
    this.sendJson(ws, msg);
  }

  private sendError(
    ws: WebSocket,
    id: number,
    code: number,
    message: string,
    sessionId?: string,
  ): void {
    const msg: Record<string, unknown> = { id, error: { code, message } };
    if (sessionId) msg.sessionId = sessionId;
    this.sendJson(ws, msg);
  }

  private isTabInScope(client: CdpClientState, tabId: number): boolean {
    if (client.scope.kind === "all") return true;
    return client.scope.allowedTabIds.has(tabId);
  }

  private getScopedTabs(client: CdpClientState): TabInfo[] {
    // A restricted page can never be driven, so it must not surface through discovery
    // either: its title and URL would otherwise leak to a client that cannot use it.
    const visibleTabs = this.extHub.getTabs().filter((t) => !t.restricted);
    if (client.scope.kind === "all") {
      return visibleTabs;
    }
    const { primaryTabId, allowedTabIds } = client.scope;
    const filtered = visibleTabs.filter((t) => allowedTabIds.has(t.tabId));
    // Ensure primaryTabId always comes first so CDP clients pick it as default page.
    filtered.sort((a, b) => {
      if (a.tabId === primaryTabId) return -1;
      if (b.tabId === primaryTabId) return 1;
      return a.index - b.index;
    });
    return filtered;
  }

  private holdTabRef(client: CdpClientState, tabId: number): void {
    if (!client.heldTabRefs.has(tabId)) {
      client.heldTabRefs.add(tabId);
      this.extHub.incrementCdpRef(tabId);
    }
  }

  private releaseTabRef(client: CdpClientState, tabId: number): void {
    if (client.heldTabRefs.delete(tabId)) {
      this.extHub.decrementCdpRef(tabId);
    }
  }

  private async attachTabForClient(
    client: CdpClientState,
    tabId: number,
    emitAttachedEvent: boolean,
  ): Promise<{ sessionId: string; targetInfo: CdpTargetInfo }> {
    const targetInfo = await this.extHub.ensureAttached(tabId);
    this.holdTabRef(client, tabId);

    let sessionId = client.rootSessionsByTab.get(tabId);
    const isNew = !sessionId;
    if (!sessionId) {
      sessionId = `pi-s-${client.id}-${tabId}`;
      client.rootSessionsByTab.set(tabId, sessionId);
      client.sessionRoutes.set(sessionId, { tabId });
    }

    // Best-effort enable flat child target auto-attach for OOPIFs/workers inside Chrome tab.
    if (isNew) {
      void this.extHub
        .sendCdpCommand(tabId, "Target.setAutoAttach", {
          autoAttach: true,
          waitForDebuggerOnStart: false,
          flatten: true,
        })
        .catch(() => {
          // Some Chrome versions or special pages may ignore/reject nested setAutoAttach
        });
    }

    const attachedInfo: CdpTargetInfo = { ...targetInfo, attached: true };
    if (emitAttachedEvent && isNew) {
      this.sendJson(client.ws, {
        method: "Target.attachedToTarget",
        params: {
          sessionId,
          targetInfo: attachedInfo,
          waitingForDebugger: false,
        },
      });
    }

    return { sessionId, targetInfo: attachedInfo };
  }

  private async handleClientMessage(client: CdpClientState, raw: string): Promise<void> {
    let msg: CdpRequestMessage;
    try {
      msg = JSON.parse(raw) as CdpRequestMessage;
    } catch {
      return;
    }

    if (typeof msg.id !== "number" || typeof msg.method !== "string") {
      return;
    }

    try {
      const targetTabId = this.resolveCommandTabId(client, msg);
      if (targetTabId !== undefined) {
        this.assertClientTabAccess(client, targetTabId);
      }
      if (msg.sessionId) {
        await this.handleSessionCommand(client, msg);
      } else {
        await this.handleRootCommand(client, msg);
      }
    } catch (err) {
      const message =
        err instanceof RelayRpcError
          ? `[${err.code}] ${err.message}`
          : err instanceof Error
            ? err.message
            : String(err);
      const isMethodNotFound = message.toLowerCase().includes("wasn't found");
      this.sendError(client.ws, msg.id, isMethodNotFound ? -32601 : -32000, message, msg.sessionId);
      if (err instanceof RelayRpcError && err.code === "UNAUTHORIZED") {
        // A revoked grant must not leave a usable socket behind: 4403 forces the client to
        // re-attach (and therefore re-authorize) before issuing any further command.
        this.closeUnauthorized(client, "UNAUTHORIZED");
      }
    }
  }

  /** Resolve the tab a message targets: session routes win, then the message's own target. */
  private resolveCommandTabId(client: CdpClientState, msg: CdpRequestMessage): number | undefined {
    if (msg.sessionId) {
      return client.sessionRoutes.get(msg.sessionId)?.tabId;
    }
    if (client.scope.kind === "tab") return client.scope.primaryTabId;
    // The global scope is authorized for any tab, not for a forbidden one, so resolving the
    // message's own target keeps the same per-tab gate in force on both scopes.
    const targetId = msg.params?.targetId;
    return typeof targetId === "string" ? (parseTargetId(targetId) ?? undefined) : undefined;
  }

  /**
   * Authorization gate applied to every client message before dispatch. A revoked grant, a
   * restricted page or an out-of-scope tab can never reach the Chrome extension.
   */
  private assertClientTabAccess(client: CdpClientState, tabId: number): void {
    if (client.scope.kind === "all") {
      // The global scope carries no per-tab grant, but the Relay stays the authority on which
      // tabs may be driven instead of leaving only the extension's own re-check.
      this.extHub.assertTabOperable(tabId);
      return;
    }
    if (!client.scope.allowedTabIds.has(tabId)) {
      throw new RelayRpcError(
        "TAB_NOT_ALLOWED",
        `Chrome tab ${tabId} is outside this CDP client scope`,
      );
    }
    // The whole socket was authorized for the primary tab, so its grant is re-validated on
    // every message, not only when the message happens to target the primary tab. A client
    // that only ever talks to a popup must not outlive the grant that admitted it.
    const primaryTabId = client.scope.primaryTabId;
    if (!this.extHub.isTabCapTokenCurrent(client.scope.grantToken, primaryTabId)) {
      throw new RelayRpcError(
        "UNAUTHORIZED",
        `Capability grant for Chrome tab ${primaryTabId} is no longer valid; re-attach the tab for a new grant`,
      );
    }
    // Keep the grant alive while the connection is in use, whatever tab the message targets.
    if (client.scope.grantToken) {
      this.extHub.renewTabCapToken(primaryTabId);
    }
    this.extHub.assertTabOperable(tabId);
  }

  private async handleRootCommand(client: CdpClientState, msg: CdpRequestMessage): Promise<void> {
    const params = msg.params ?? {};

    switch (msg.method) {
      case "Browser.getVersion": {
        const versionInfo = this.extHub.getBrowserVersionInfo();
        this.sendResult(client.ws, msg.id, {
          protocolVersion: "1.3",
          product: versionInfo.product,
          revision: "@pi-browser-relay",
          userAgent: versionInfo.userAgent,
          jsVersion: "14.0.0",
        });
        return;
      }

      case "Browser.close": {
        // CRITICAL SAFETY GUARD: Never close the user's real Chrome browser!
        this.sendResult(client.ws, msg.id, {});
        setImmediate(() => {
          try {
            client.ws.close(1000, "CDP session closed");
          } catch {
            // ignore
          }
        });
        return;
      }

      case "Browser.getWindowForTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : undefined;
        const tabId =
          parseTargetId(targetId) ??
          (client.scope.kind === "tab" ? client.scope.primaryTabId : undefined);
        const tab = tabId ? this.extHub.getTab(tabId) : undefined;
        this.sendResult(client.ws, msg.id, {
          windowId: tab?.windowId ?? 1,
          bounds: {
            left: 0,
            top: 0,
            width: 1280,
            height: 800,
            windowState: "normal",
          },
        });
        return;
      }

      case "Browser.getWindowBounds": {
        this.sendResult(client.ws, msg.id, {
          bounds: {
            left: 0,
            top: 0,
            width: 1280,
            height: 800,
            windowState: "normal",
          },
        });
        return;
      }

      case "Browser.setWindowBounds":
      case "Target.setRemoteLocations": {
        this.sendResult(client.ws, msg.id, {});
        return;
      }

      case "Target.getBrowserContexts": {
        this.sendResult(client.ws, msg.id, { browserContextIds: [] });
        return;
      }

      case "Target.createBrowserContext": {
        this.sendResult(client.ws, msg.id, { browserContextId: "default" });
        return;
      }

      case "Target.disposeBrowserContext": {
        this.sendResult(client.ws, msg.id, {});
        return;
      }

      case "Target.getTargets": {
        const tabs = this.getScopedTabs(client);
        const targetInfos = tabs.map((tab) => ({
          ...toCdpTargetInfo(tab),
          attached: client.rootSessionsByTab.has(tab.tabId) || tab.attached,
        }));
        this.sendResult(client.ws, msg.id, { targetInfos });
        return;
      }

      case "Target.getTargetInfo": {
        const targetId = typeof params.targetId === "string" ? params.targetId : undefined;
        const tabId =
          parseTargetId(targetId) ??
          (client.scope.kind === "tab" ? client.scope.primaryTabId : undefined);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? "default"}`);
        }
        const tab = this.extHub.getTab(tabId);
        if (!tab) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Tab ${tabId} not found`);
        }
        this.sendResult(client.ws, msg.id, { targetInfo: toCdpTargetInfo(tab) });
        return;
      }

      case "Target.setDiscoverTargets": {
        client.discoverTargets = Boolean(params.discover);
        if (client.discoverTargets) {
          for (const tab of this.getScopedTabs(client)) {
            const info = toCdpTargetInfo(tab);
            client.announcedTargets.set(tab.tabId, JSON.stringify(info));
            this.sendJson(client.ws, {
              method: "Target.targetCreated",
              params: { targetInfo: info },
            });
          }
        }
        this.sendResult(client.ws, msg.id, {});
        return;
      }

      case "Target.setAutoAttach": {
        client.autoAttach = Boolean(params.autoAttach);
        if (client.autoAttach) {
          const tabs = this.getScopedTabs(client);
          for (const tab of tabs) {
            try {
              await this.attachTabForClient(client, tab.tabId, true);
            } catch (err) {
              // In single-tab scoped mode, propagate attach error immediately so the caller knows why!
              if (client.scope.kind === "tab" && tab.tabId === client.scope.primaryTabId) {
                throw err;
              }
            }
          }
        }
        this.sendResult(client.ws, msg.id, {});
        return;
      }

      case "Target.attachToTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : undefined;
        const tabId = parseTargetId(targetId);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? ""}`);
        }
        const { sessionId } = await this.attachTabForClient(client, tabId, true);
        this.sendResult(client.ws, msg.id, { sessionId });
        return;
      }

      case "Target.detachFromTarget": {
        const sessionId = typeof params.sessionId === "string" ? params.sessionId : undefined;
        const targetId = typeof params.targetId === "string" ? params.targetId : undefined;
        let tabId = parseTargetId(targetId);
        let resolvedSessionId = sessionId;

        if (sessionId) {
          const route = client.sessionRoutes.get(sessionId);
          if (route) {
            tabId = route.tabId;
            if (!route.childSessionId) {
              client.rootSessionsByTab.delete(route.tabId);
            } else {
              client.childReverseMap.delete(`${route.tabId}:${route.childSessionId}`);
            }
            client.sessionRoutes.delete(sessionId);
          }
        } else if (tabId) {
          resolvedSessionId = client.rootSessionsByTab.get(tabId);
          if (resolvedSessionId) {
            client.rootSessionsByTab.delete(tabId);
            client.sessionRoutes.delete(resolvedSessionId);
          }
        }

        if (tabId && !client.rootSessionsByTab.has(tabId)) {
          this.releaseTabRef(client, tabId);
        }

        if (resolvedSessionId) {
          this.sendJson(client.ws, {
            method: "Target.detachedFromTarget",
            params: {
              sessionId: resolvedSessionId,
              targetId: tabId ? toTargetId(tabId) : undefined,
            },
          });
        }
        this.sendResult(client.ws, msg.id, {});
        return;
      }

      case "Target.activateTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : undefined;
        const tabId = parseTargetId(targetId);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? ""}`);
        }
        await this.extHub.activateTab(tabId);
        this.sendResult(client.ws, msg.id, {});
        return;
      }

      case "Target.createTarget": {
        // A tab-scoped grant must never widen itself: a brand new tab is not an authorized
        // tab, so opening one requires the global scope.
        if (client.scope.kind === "tab") {
          throw new RelayRpcError(
            "TAB_NOT_ALLOWED",
            "Creating Chrome tabs requires the global CDP scope (/cdp/<token>/all); a tab-scoped grant cannot widen itself",
          );
        }
        const url = typeof params.url === "string" ? params.url : "about:blank";
        const tab = await this.extHub.createTab(url, false);
        const targetInfo = toCdpTargetInfo(tab);
        if (client.discoverTargets) {
          client.announcedTargets.set(tab.tabId, JSON.stringify(targetInfo));
          this.sendJson(client.ws, {
            method: "Target.targetCreated",
            params: { targetInfo },
          });
        }
        if (client.autoAttach && !tab.restricted) {
          try {
            await this.attachTabForClient(client, tab.tabId, true);
          } catch {
            // New blank tabs may briefly fail before navigation; ignore
          }
        }
        this.sendResult(client.ws, msg.id, { targetId: toTargetId(tab.tabId) });
        return;
      }

      case "Target.closeTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : undefined;
        const tabId = parseTargetId(targetId);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? ""}`);
        }
        await this.extHub.closeTab(tabId);
        this.sendResult(client.ws, msg.id, { success: true });
        return;
      }

      default: {
        // Support clients treating `/cdp/<token>/tab/<tabId>` as a direct Page-level WS!
        if (client.scope.kind === "tab") {
          const tabId = client.scope.primaryTabId;
          const tab = this.extHub.assertTabOperable(tabId);
          // Never re-attach implicitly: a detached tab must be re-authorized by a new
          // attach call instead of silently regaining a debugger session.
          if (!tab.attached) {
            throw new RelayRpcError(
              "DEBUGGER_DETACHED",
              `Chrome tab ${tabId} is no longer attached; re-attach it to obtain a new grant`,
            );
          }
          this.holdTabRef(client, tabId);
          client.directPageMode = true;
          const result = await this.extHub.sendCdpCommand(tabId, msg.method, msg.params);
          this.sendResult(client.ws, msg.id, result ?? {});
          return;
        }
        this.sendError(client.ws, msg.id, -32601, `Unsupported browser-level CDP method: ${msg.method}`);
      }
    }
  }

  private async handleSessionCommand(client: CdpClientState, msg: CdpRequestMessage): Promise<void> {
    const sessionId = msg.sessionId!;
    const route = client.sessionRoutes.get(sessionId);
    if (!route) {
      throw new RelayRpcError("DEBUGGER_DETACHED", `Unknown or detached CDP session: ${sessionId}`);
    }

    // Intercept Target.setAutoAttach inside a page session so waitForDebuggerOnStart never stalls.
    if (msg.method === "Target.setAutoAttach") {
      try {
        const normalizedParams: Record<string, unknown> = {
          ...(msg.params ?? {}),
          waitForDebuggerOnStart: false,
          flatten: true,
        };
        const result = await this.extHub.sendCdpCommand(
          route.tabId,
          "Target.setAutoAttach",
          normalizedParams,
          route.childSessionId,
        );
        this.sendResult(client.ws, msg.id, result ?? {}, sessionId);
      } catch {
        this.sendResult(client.ws, msg.id, {}, sessionId);
      }
      return;
    }

    if (msg.method === "Browser.close") {
      this.sendResult(client.ws, msg.id, {}, sessionId);
      return;
    }

    const result = await this.extHub.sendCdpCommand(
      route.tabId,
      msg.method,
      msg.params,
      route.childSessionId,
    );
    this.sendResult(client.ws, msg.id, result ?? {}, sessionId);
  }

  private handleExtensionDebuggerEvent(payload: DebuggerEventPayload): void {
    const { tabId, sessionId: extChildSessionId, method, params } = payload;

    for (const client of this.clients) {
      if (!this.isTabInScope(client, tabId)) continue;
      const rootSessionId = client.rootSessionsByTab.get(tabId);
      if (!rootSessionId && !client.directPageMode) continue;

      // Child target attached (OOPIF iframe / worker)
      if (method === "Target.attachedToTarget" && params && typeof params.sessionId === "string") {
        const childSid = params.sessionId;
        const reverseKey = `${tabId}:${childSid}`;
        const clientChildSid = `pi-c-${client.id}-${tabId}-${childSid}`;
        client.sessionRoutes.set(clientChildSid, { tabId, childSessionId: childSid });
        client.childReverseMap.set(reverseKey, clientChildSid);

        const forwardedParams = { ...params, sessionId: clientChildSid };
        const out: Record<string, unknown> = { method, params: forwardedParams };
        if (rootSessionId) {
          out.sessionId = extChildSessionId
            ? client.childReverseMap.get(`${tabId}:${extChildSessionId}`) ?? rootSessionId
            : rootSessionId;
        }
        this.sendJson(client.ws, out);
        continue;
      }

      if (method === "Target.detachedFromTarget" && params && typeof params.sessionId === "string") {
        const childSid = params.sessionId;
        const reverseKey = `${tabId}:${childSid}`;
        const clientChildSid = client.childReverseMap.get(reverseKey);
        if (clientChildSid) {
          client.childReverseMap.delete(reverseKey);
          client.sessionRoutes.delete(clientChildSid);
          const out: Record<string, unknown> = {
            method,
            params: { ...params, sessionId: clientChildSid },
          };
          if (rootSessionId) out.sessionId = rootSessionId;
          this.sendJson(client.ws, out);
        }
        continue;
      }

      // Event from a child OOPIF/worker session
      if (extChildSessionId) {
        const clientChildSid = client.childReverseMap.get(`${tabId}:${extChildSessionId}`);
        if (clientChildSid) {
          this.sendJson(client.ws, {
            method,
            params: params ?? {},
            sessionId: clientChildSid,
          });
        }
        continue;
      }

      // Event from the root tab session
      if (rootSessionId) {
        this.sendJson(client.ws, {
          method,
          params: params ?? {},
          sessionId: rootSessionId,
        });
      } else if (client.directPageMode && client.scope.kind === "tab" && client.scope.primaryTabId === tabId) {
        this.sendJson(client.ws, {
          method,
          params: params ?? {},
        });
      }
    }
  }

  /**
   * Drop every CDP session route this client holds for `tabId` and release its refcount.
   * Returns the synthetic root sessionId so callers can emit `Target.detachedFromTarget`.
   */
  private dropTabSessions(client: CdpClientState, tabId: number): string | undefined {
    const rootSessionId = client.rootSessionsByTab.get(tabId);
    if (rootSessionId) {
      client.rootSessionsByTab.delete(tabId);
      client.sessionRoutes.delete(rootSessionId);
    }
    for (const [key, childSid] of [...client.childReverseMap.entries()]) {
      if (key.startsWith(`${tabId}:`)) {
        client.childReverseMap.delete(key);
        client.sessionRoutes.delete(childSid);
      }
    }
    this.releaseTabRef(client, tabId);
    return rootSessionId;
  }

  private handleExtensionDebuggerDetached(tabId: number, _reason: string): void {
    for (const client of this.clients) {
      const rootSessionId = this.dropTabSessions(client, tabId);
      if (!rootSessionId) continue;
      this.sendJson(client.ws, {
        method: "Target.detachedFromTarget",
        params: {
          sessionId: rootSessionId,
          targetId: toTargetId(tabId),
        },
      });
    }
  }

  /**
   * Single exit path for a socket that lost its authorization: 4403 plus the documented
   * `Authorization revoked: <reason>` wording. The client leaves the routing set first, so
   * nothing can be forwarded to it between the decision and the socket actually closing.
   */
  private closeUnauthorized(client: CdpClientState, reason: AuthorizationCloseReason): void {
    this.cleanupClient(client);
    if (client.ws.readyState === 1) {
      client.ws.close(4403, `Authorization revoked: ${reason}`);
    }
  }

  /**
   * The tab lost its authorization (detached, closed, restricted, grant expired, extension
   * gone). Sessions riding on it are dropped, the tab leaves every tab-scoped scope, and the
   * primary tab's socket is closed with 4403 because the whole connection was authorized for
   * that tab. A revoked popup only shrinks the scope so the primary tab's session keeps working.
   *
   * Discovery routes a restricted tab through this same path, so a tab observed as forbidden
   * can never stay inside a scope even if the revocation event itself were missed.
   */
  private handleAuthorizationRevoked(tabId: number, reason: AuthorizationRevocationReason): void {
    for (const client of [...this.clients]) {
      client.announcedTargets.delete(tabId);
      if (!this.isTabInScope(client, tabId)) continue;

      const rootSessionId = this.dropTabSessions(client, tabId);
      if (rootSessionId) {
        this.sendJson(client.ws, {
          method: "Target.detachedFromTarget",
          params: { sessionId: rootSessionId, targetId: toTargetId(tabId) },
        });
      }

      if (client.scope.kind !== "tab") continue;
      if (client.scope.primaryTabId === tabId) {
        this.closeUnauthorized(client, reason);
      } else {
        client.scope.allowedTabIds.delete(tabId);
      }
    }
  }

  private handleTabCreated(tab: TabInfo): void {
    this.handleTabDiscovered(tab);
  }

  private handleTabUpdated(tab: TabInfo): void {
    this.handleTabDiscovered(tab);
  }

  /**
   * The only place a tab-scoped client gains a new tab: a popup opened by a tab that is
   * already in scope. Restricted pages, tabs without a known opener and tabs that are
   * already enrolled all fall through, so lifecycle events cannot widen the scope.
   */
  private enrollPopupTarget(client: CdpClientState, tab: TabInfo): boolean {
    if (client.scope.kind !== "tab") return false;
    if (client.scope.allowedTabIds.has(tab.tabId)) return false;
    if (tab.restricted) return false;
    if (typeof tab.openerTabId !== "number") return false;
    if (!client.scope.allowedTabIds.has(tab.openerTabId)) return false;
    client.scope.allowedTabIds.add(tab.tabId);
    return true;
  }

  /**
   * Single discovery path for tabCreated and tabUpdated: enroll a popup if the rules allow
   * it, announce it once, auto-attach it when the client asked for that, and report later
   * changes as Target.targetInfoChanged.
   */
  private handleTabDiscovered(tab: TabInfo): void {
    // A restricted page can never be driven, so it must not stay in any scope. Routing this
    // through the revocation path keeps one implementation instead of a parallel copy.
    if (tab.restricted) {
      this.handleAuthorizationRevoked(tab.tabId, "TAB_RESTRICTED");
      return;
    }

    const info = toCdpTargetInfo(tab);
    const signature = JSON.stringify(info);

    for (const client of this.clients) {
      this.enrollPopupTarget(client, tab);
      if (!this.isTabInScope(client, tab.tabId)) continue;

      const announced = client.announcedTargets.get(tab.tabId);
      if (announced === undefined) {
        client.announcedTargets.set(tab.tabId, signature);
        if (client.discoverTargets) {
          this.sendJson(client.ws, {
            method: "Target.targetCreated",
            params: { targetInfo: info },
          });
        }
        // A popup whose opener only shows up in a later tab.updated still gets mounted.
        if (client.autoAttach && !client.rootSessionsByTab.has(tab.tabId)) {
          void this.attachTabForClient(client, tab.tabId, true).catch(() => {
            // Newly spawned tabs may not be ready yet; ignore transient attach failure
          });
        }
        continue;
      }

      // ExtHub emits tabCreated + tabUpdated for a tab first appearance; only a real change
      // is worth a second event.
      if (announced === signature) continue;
      client.announcedTargets.set(tab.tabId, signature);
      if (!client.discoverTargets) continue;
      this.sendJson(client.ws, {
        method: "Target.targetInfoChanged",
        params: { targetInfo: info },
      });
    }
  }

  private handleTabRemoved(tabId: number): void {
    const targetId = toTargetId(tabId);
    for (const client of this.clients) {
      client.announcedTargets.delete(tabId);
      if (!this.isTabInScope(client, tabId)) continue;
      const rootSessionId = client.rootSessionsByTab.get(tabId);
      if (rootSessionId) {
        client.rootSessionsByTab.delete(tabId);
        client.sessionRoutes.delete(rootSessionId);
        this.releaseTabRef(client, tabId);
        this.sendJson(client.ws, {
          method: "Target.detachedFromTarget",
          params: { sessionId: rootSessionId, targetId },
        });
      }
      if (client.discoverTargets) {
        this.sendJson(client.ws, {
          method: "Target.targetDestroyed",
          params: { targetId },
        });
      }
    }
  }
}
