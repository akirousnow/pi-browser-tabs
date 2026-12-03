import http from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import {
  DEFAULT_RELAY_PORT,
  PROTOCOL_VERSION,
  buildScopedCdpUrl,
  isCapabilityToken,
  type RelayClientEvent,
  type TabInfo,
} from "@pi-browser-tabs/protocol";
import {
  extractBearerToken,
  validateApiRequest,
  validateCdpRequest,
  validateExtensionUpgrade,
} from "./auth.js";
import { CdpRouter, type CdpClientScope } from "./cdp-router.js";
import { normalizeRelayHost } from "./config.js";
import { ExtHub, RelayRpcError, toTargetId } from "./ext-hub.js";

export interface RelayServerOptions {
  host?: string;
  port?: number;
  token: string;
  allowTestOrigin?: boolean;
  allowedExtensionId?: string;
  rpcTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  idleCheckIntervalMs?: number;
  capTokenTtlMs?: number;
  onShutdownRequested?: () => void;
}

export interface RelayServerInstance {
  readonly host: string;
  readonly port: number;
  readonly token: string;
  readonly extHub: ExtHub;
  readonly cdpRouter: CdpRouter;
  close(): Promise<void>;
}

function sendJsonResponse(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(payload);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 1024 * 1024) {
      throw new RelayRpcError("INTERNAL_ERROR", "Request body too large");
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function rejectUpgrade(socket: import("node:stream").Duplex, status: number, message: string): void {
  socket.write(
    `HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Type: text/plain\r\n\r\n${message}`,
  );
  socket.destroy();
}

function errorStatusCode(err: unknown): number {
  if (err instanceof RelayRpcError) {
    switch (err.code) {
      case "UNAUTHORIZED":
        return 401;
      case "TAB_NOT_FOUND":
        return 404;
      case "TAB_RESTRICTED":
      case "TAB_NOT_ALLOWED":
        return 403;
      case "DEBUGGER_CONFLICT":
        return 409;
      case "EXTENSION_DISCONNECTED":
        return 503;
      case "TIMEOUT":
        return 504;
      default:
        return 500;
    }
  }
  return 500;
}

export async function createRelayServer(
  options: RelayServerOptions,
): Promise<RelayServerInstance> {
  // Fail fast instead of binding a routable interface: the Relay only serves loopback clients.
  const host = normalizeRelayHost(options.host);
  const requestedPort = options.port ?? DEFAULT_RELAY_PORT;
  const token = options.token;

  const startedAt = Date.now();
  const extHub = new ExtHub({
    host,
    port: requestedPort,
    rpcTimeoutMs: options.rpcTimeoutMs,
    heartbeatIntervalMs: options.heartbeatIntervalMs,
    heartbeatTimeoutMs: options.heartbeatTimeoutMs,
    idleCheckIntervalMs: options.idleCheckIntervalMs,
    capTokenTtlMs: options.capTokenTtlMs,
  });
  const cdpRouter = new CdpRouter(extHub);

  const eventClients = new Set<WebSocket>();
  const broadcastEvent = (ev: RelayClientEvent): void => {
    const raw = JSON.stringify(ev);
    for (const ws of eventClients) {
      if (ws.readyState === 1) {
        ws.send(raw);
      }
    }
  };

  extHub.on("tabsChanged", (tabs: TabInfo[]) => {
    broadcastEvent({ type: "tabs", tabs });
  });
  extHub.on("tabRemoved", (tabId: number) => {
    broadcastEvent({ type: "tab.removed", tabId });
  });
  extHub.on("statusChanged", () => {
    broadcastEvent({ type: "status", status: extHub.getStatus() });
  });
  extHub.on("debuggerDetached", ({ tabId, reason }: { tabId: number; reason: string }) => {
    broadcastEvent({ type: "debugger.detached", tabId, reason });
  });

  const wss = new WebSocketServer({ noServer: true });
  let boundPort = requestedPort;

  const formatJsonListEntry = (tab: TabInfo, wsUrl: string) => ({
    id: toTargetId(tab.tabId),
    type: "page",
    title: tab.title,
    url: tab.url,
    description: "",
    devtoolsFrontendUrl: "",
    webSocketDebuggerUrl: wsUrl,
  });

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", `http://${host}:${boundPort}`);
    const pathname = url.pathname;

    try {
      // Unauthenticated liveness probe (exposes no token or tab content)
      if (method === "GET" && pathname === "/health") {
        const status = extHub.getStatus();
        sendJsonResponse(res, 200, {
          ok: true,
          version: PROTOCOL_VERSION,
          startedAt,
          pid: status.pid,
          port: boundPort,
          extensionConnected: status.extensionConnected,
          tabCount: status.tabCount,
        });
        return;
      }

      // Scoped CDP HTTP discovery: /cdp/<token>/tab/<tabId>/json(/version|/list)
      const scopedHttpMatch = pathname.match(
        /^\/cdp\/(?:([^/]+)\/)?tab\/(\d+)\/(json(?:\/version|\/list)?)$/,
      );
      if (method === "GET" && scopedHttpMatch) {
        const pathToken = scopedHttpMatch[1];
        const tabId = Number.parseInt(scopedHttpMatch[2]!, 10);
        const sub = scopedHttpMatch[3]!;
        const auth = validateCdpRequest(req, url, token, pathToken, (provided) =>
          extHub.verifyTabCapToken(provided, tabId),
        );
        if (!auth.ok) {
          sendJsonResponse(res, 401, { error: auth.reason });
          return;
        }
        const effectiveToken = pathToken ?? extHub.issueTabCapToken(tabId).token;
        const wsUrl = buildScopedCdpUrl(host, boundPort, effectiveToken, tabId);
        const versionInfo = extHub.getBrowserVersionInfo();
        if (sub === "json/version") {
          sendJsonResponse(res, 200, {
            Browser: versionInfo.product,
            "Protocol-Version": "1.3",
            "User-Agent": versionInfo.userAgent,
            "V8-Version": "14.0",
            "WebKit-Version": "537.36",
            webSocketDebuggerUrl: wsUrl,
          });
          return;
        }
        const tab = extHub.getTab(tabId);
        sendJsonResponse(res, 200, tab ? [formatJsonListEntry(tab, wsUrl)] : []);
        return;
      }

      // Global CDP HTTP discovery: /json/version, /json/list, /json
      if (method === "GET" && (pathname === "/json/version" || pathname === "/json/list" || pathname === "/json")) {
        const auth = validateCdpRequest(req, url, token);
        if (!auth.ok) {
          sendJsonResponse(res, 401, { error: auth.reason });
          return;
        }
        const versionInfo = extHub.getBrowserVersionInfo();
        if (pathname === "/json/version") {
          sendJsonResponse(res, 200, {
            Browser: versionInfo.product,
            "Protocol-Version": "1.3",
            "User-Agent": versionInfo.userAgent,
            webSocketDebuggerUrl: `ws://${host}:${boundPort}/cdp/${encodeURIComponent(token)}/all`,
          });
          return;
        }
        const entries = extHub
          .getTabs()
          .filter((t) => !t.restricted)
          .map((t) => formatJsonListEntry(t, buildScopedCdpUrl(host, boundPort, token, t.tabId)));
        sendJsonResponse(res, 200, entries);
        return;
      }

      // Control API endpoints (/api/*)
      if (pathname.startsWith("/api/")) {
        const auth = validateApiRequest(req, url, token);
        if (!auth.ok) {
          sendJsonResponse(res, 401, { error: auth.reason });
          return;
        }

        if (method === "POST" && pathname === "/api/shutdown") {
          sendJsonResponse(res, 200, { ok: true, shuttingDown: true, pid: process.pid });
          if (options.onShutdownRequested) {
            setImmediate(() => options.onShutdownRequested!());
          }
          return;
        }

        if (method === "GET" && pathname === "/api/status") {
          sendJsonResponse(res, 200, extHub.getStatus());
          return;
        }

        if (method === "GET" && pathname === "/api/tabs") {
          sendJsonResponse(res, 200, {
            tabs: extHub.getTabs(),
            status: extHub.getStatus(),
          });
          return;
        }

        if (method === "POST" && pathname === "/api/tabs/detach-all") {
          const detached = await extHub.detachAll();
          sendJsonResponse(res, 200, { ok: true, detached });
          return;
        }

        if (method === "POST" && pathname === "/api/tabs/create") {
          const body = await readJsonBody(req);
          const tab = await extHub.createTab(
            typeof body.url === "string" ? body.url : undefined,
            Boolean(body.active),
          );
          sendJsonResponse(res, 200, { ok: true, tab });
          return;
        }

        const tabActionMatch = pathname.match(/^\/api\/tabs\/(\d+)\/(attach|detach|activate|close)$/);
        if (method === "POST" && tabActionMatch) {
          const tabId = Number.parseInt(tabActionMatch[1]!, 10);
          const action = tabActionMatch[2]!;
          if (action === "attach") {
            const targetInfo = await extHub.ensureAttached(tabId);
            const cap = extHub.issueTabCapToken(tabId);
            sendJsonResponse(res, 200, {
              ok: true,
              tab: extHub.getTab(tabId),
              targetInfo,
              cdpToken: cap.token,
              cdpTokenExpiresAt: cap.expiresAt,
              cdpUrl: buildScopedCdpUrl(host, boundPort, cap.token, tabId),
            });
            return;
          }
          if (action === "detach") {
            const detached = await extHub.detachTab(tabId);
            sendJsonResponse(res, 200, { ok: true, detached });
            return;
          }
          if (action === "activate") {
            const tab = await extHub.activateTab(tabId);
            sendJsonResponse(res, 200, { ok: true, tab });
            return;
          }
          if (action === "close") {
            const closed = await extHub.closeTab(tabId);
            sendJsonResponse(res, 200, { ok: true, closed });
            return;
          }
        }
      }

      sendJsonResponse(res, 404, { error: "Not found" });
    } catch (err) {
      const code = err instanceof RelayRpcError ? err.code : "INTERNAL_ERROR";
      const message = err instanceof Error ? err.message : String(err);
      sendJsonResponse(res, errorStatusCode(err), { ok: false, errorCode: code, error: message });
    }
  });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", `http://${host}:${boundPort}`);
    const pathname = url.pathname;

    // 1. Chrome Extension tunnel: WS /ext
    if (pathname === "/ext") {
      const auth = validateExtensionUpgrade(req, url, token, {
        allowTestOrigin: options.allowTestOrigin,
        allowedExtensionId: options.allowedExtensionId,
      });
      if (!auth.ok) {
        rejectUpgrade(socket, 403, auth.reason ?? "Forbidden");
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        extHub.handleExtensionConnection(ws);
      });
      return;
    }

    // 2. Pi Extension live event stream: WS /api/events
    if (pathname === "/api/events") {
      const auth = validateApiRequest(req, url, token);
      if (!auth.ok) {
        rejectUpgrade(socket, 401, auth.reason ?? "Unauthorized");
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        eventClients.add(ws);
        // Immediately push current status and tab snapshot on connect.
        ws.send(JSON.stringify({ type: "status", status: extHub.getStatus() } satisfies RelayClientEvent));
        ws.send(JSON.stringify({ type: "tabs", tabs: extHub.getTabs() } satisfies RelayClientEvent));
        ws.on("close", () => {
          eventClients.delete(ws);
        });
        ws.on("error", () => {
          eventClients.delete(ws);
        });
      });
      return;
    }

    // 3. Per-Tab Scoped CDP WebSocket: WS /cdp/<token>/tab/<tabId> or WS /cdp/tab/<tabId>
    const scopedMatch = pathname.match(/^\/cdp\/(?:([^/]+)\/)?tab\/(\d+)\/?$/);
    if (scopedMatch) {
      const pathToken = scopedMatch[1];
      const tabId = Number.parseInt(scopedMatch[2]!, 10);
      const auth = validateCdpRequest(req, url, token, pathToken, (provided) =>
        extHub.verifyTabCapToken(provided, tabId),
      );
      if (!auth.ok) {
        rejectUpgrade(socket, 401, auth.reason ?? "Unauthorized");
        return;
      }
      // Only a capability token is a revocable per-tab grant; a master-token handshake is
      // governed by the tab's mount state alone, so it records no grantToken.
      const presentedToken =
        pathToken ?? extractBearerToken(req) ?? url.searchParams.get("token") ?? undefined;
      const scope: CdpClientScope = {
        kind: "tab",
        primaryTabId: tabId,
        allowedTabIds: new Set([tabId]),
        grantToken: isCapabilityToken(presentedToken) ? presentedToken : undefined,
      };
      wss.handleUpgrade(req, socket, head, (ws) => {
        cdpRouter.handleConnection(ws, scope);
      });
      return;
    }

    // 4. Global CDP WebSocket: WS /cdp/<token>/all or WS /cdp/all
    const globalMatch = pathname.match(/^\/cdp\/(?:([^/]+)\/)?all\/?$/);
    if (globalMatch) {
      const pathToken = globalMatch[1];
      const auth = validateCdpRequest(req, url, token, pathToken);
      if (!auth.ok) {
        rejectUpgrade(socket, 401, auth.reason ?? "Unauthorized");
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        cdpRouter.handleConnection(ws, { kind: "all" });
      });
      return;
    }

    rejectUpgrade(socket, 404, "Not Found");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => {
      server.off("error", reject);
      const addr = server.address() as AddressInfo | null;
      if (addr) {
        boundPort = addr.port;
        extHub.setBoundPort(boundPort);
      }
      resolve();
    });
  });

  return {
    host,
    port: boundPort,
    token,
    extHub,
    cdpRouter,
    async close() {
      extHub.dispose();
      for (const ws of eventClients) {
        try {
          ws.close(1001, "Relay shutting down");
        } catch {
          // ignore
        }
      }
      eventClients.clear();
      await new Promise<void>((resolve) => {
        wss.close(() => {
          server.close(() => resolve());
        });
      });
    },
  };
}
