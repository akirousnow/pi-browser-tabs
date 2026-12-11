import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import {
  DEFAULT_IDLE_DETACH_MINUTES,
  buildScopedCdpUrl,
  type ErrorCode,
  type ExtToRelayMessage,
  type RelayToExtMessage,
  type RelayStatus,
  type TabInfo,
} from "@pi-browser-tabs/protocol";
import { createRelayServer, type RelayServerInstance } from "./server.js";

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Fail fast instead of hanging until the vitest timeout when an expected revocation never happens. */
async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Poll instead of sleeping a fixed amount when waiting for an async side effect. */
async function waitUntil(predicate: () => boolean, message: string, ms = 2_000): Promise<void> {
  const startedAt = Date.now();
  while (!predicate()) {
    if (Date.now() - startedAt > ms) throw new Error(`Timed out waiting for ${message}`);
    await sleep(5);
  }
}

function makeTab(tabId: number, overrides: Partial<TabInfo> = {}): TabInfo {
  return {
    tabId,
    windowId: 1,
    index: tabId,
    title: `Tab ${tabId}`,
    url: `http://localhost:${3000 + tabId}`,
    active: false,
    pinned: false,
    incognito: false,
    attached: false,
    allowed: false,
    restricted: false,
    ...overrides,
  };
}

async function attachTab(port: number, token: string, tabId: number) {
  const res = await fetch(`http://127.0.0.1:${port}/api/tabs/${tabId}/attach`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.status).toBe(200);
  return (await res.json()) as { cdpToken: string; cdpUrl: string };
}

interface MockExtension {
  ws: WebSocket;
  attachCalls: number[];
  detachCalls: number[];
  createCalls: string[];
  receivedCommands: Array<{ tabId: number; sessionId?: string; method: string; params?: any }>;
  send(msg: ExtToRelayMessage): void;
}

/**
 * Minimal mock Chrome extension: answers ping/rpc and records attach/detach/sendCommand so
 * revocation tests can prove the relay neither forwards commands nor silently re-attaches.
 */
async function createMockExtension(
  port: number,
  token: string,
  tabs: TabInfo[],
  options: {
    authMode?: "on-demand" | "manual-allowlist";
    blockedDomains?: string[];
    commandError?: { errorCode: ErrorCode; errorMessage: string };
  } = {},
): Promise<MockExtension> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ext?token=${token}`);
  const attachCalls: number[] = [];
  const detachCalls: number[] = [];
  const createCalls: string[] = [];
  const receivedCommands: MockExtension["receivedCommands"] = [];
  const send = (msg: ExtToRelayMessage) => ws.send(JSON.stringify(msg));

  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString("utf8")) as RelayToExtMessage;
    if (msg.type === "ping") {
      send({ type: "pong", ts: msg.ts });
      return;
    }
    if (msg.type !== "rpc.request") return;
    const tabId = Number(msg.params?.tabId);
    switch (msg.method) {
      case "debugger.attach": {
        attachCalls.push(tabId);
        send({
          type: "rpc.response",
          id: msg.id,
          ok: true,
          result: {
            tabId,
            targetInfo: {
              targetId: `tab-${tabId}`,
              type: "page",
              title: `Tab ${tabId}`,
              url: `http://localhost:${3000 + tabId}`,
              attached: true,
              canAccessOpener: false,
            },
          },
        });
        return;
      }
      case "debugger.detach": {
        detachCalls.push(tabId);
        send({ type: "rpc.response", id: msg.id, ok: true, result: { detached: true } });
        return;
      }
      case "debugger.sendCommand": {
        const sessionId =
          typeof msg.params?.sessionId === "string" ? msg.params.sessionId : undefined;
        receivedCommands.push({
          tabId,
          sessionId,
          method: String(msg.params?.method),
          params: msg.params?.params,
        });
        if (options.commandError) {
          send({ type: "rpc.response", id: msg.id, ok: false, ...options.commandError });
          return;
        }
        send({
          type: "rpc.response",
          id: msg.id,
          ok: true,
          result: { result: { type: "string", value: `ok:${tabId}` } },
        });
        return;
      }
      case "tab.create": {
        const url = String(msg.params?.url ?? "about:blank");
        createCalls.push(url);
        send({
          type: "rpc.response",
          id: msg.id,
          ok: true,
          result: makeTab(900, { title: "Created Tab", url, index: 9 }),
        });
        return;
      }
      default: {
        send({ type: "rpc.response", id: msg.id, ok: true, result: {} });
      }
    }
  });

  await waitForOpen(ws);
  send({
    type: "hello",
    extensionId: "mock-ext",
    version: "0.2.0",
    browserProduct: "Chrome/158.0.8127.36",
    userAgent: "Mozilla/5.0 Chrome/158.0.8127.36",
    authMode: options.authMode ?? "on-demand",
    blockedDomains: options.blockedDomains ?? [],
    idleDetachMinutes: 10,
  });
  send({ type: "tabs.sync", tabs });
  await sleep(30);
  return { ws, attachCalls, detachCalls, createCalls, receivedCommands, send };
}

interface CloseInfo {
  code: number;
  reason: string;
}

function createCdpClient(url: string, headers?: Record<string, string>) {
  const ws = new WebSocket(url, { headers });
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  const events: Array<{ method: string; params?: any; sessionId?: string }> = [];
  let nextId = 1;
  let closeInfo: CloseInfo | null = null;
  let resolveClosed: (info: CloseInfo) => void = () => {};
  const closed = new Promise<CloseInfo>((resolve) => {
    resolveClosed = resolve;
  });

  ws.on("close", (code, reason) => {
    closeInfo = { code, reason: reason.toString("utf8") };
    resolveClosed(closeInfo);
    for (const [, p] of pending) {
      p.reject(new Error(`CDP socket closed (${code}) before the command completed`));
    }
    pending.clear();
  });

  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString("utf8"));
    if (typeof msg.id === "number") {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) {
        p.reject(new Error(msg.error.message));
      } else {
        p.resolve(msg.result);
      }
    } else if (typeof msg.method === "string") {
      events.push(msg);
    }
  });

  return {
    ws,
    events,
    closed,
    get closeInfo(): CloseInfo | null {
      return closeInfo;
    },
    ready: waitForOpen(ws),
    send(method: string, params?: Record<string, unknown>, sessionId?: string): Promise<any> {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        const payload: Record<string, unknown> = { id, method, params };
        if (sessionId) payload.sessionId = sessionId;
        ws.send(JSON.stringify(payload));
      });
    },
    close(): Promise<void> {
      return new Promise((resolve) => {
        if (ws.readyState === WebSocket.CLOSED) return resolve();
        ws.once("close", () => resolve());
        ws.close();
      });
    },
  };
}

describe("Relay Server + Scoped CDP Router", () => {
  let relay: RelayServerInstance | null = null;
  const openSockets: WebSocket[] = [];

  afterEach(async () => {
    for (const ws of openSockets.splice(0)) {
      try {
        ws.terminate();
      } catch {
        // ignore
      }
    }
    if (relay) {
      await relay.close();
      relay = null;
    }
  });

  /**
   * Attach a tab, open a scoped CDP socket for it and mount it through Target.setAutoAttach,
   * so a test starts from "authorized and drivable" in one line.
   */
  async function setupScopedClient(port: number, token: string, tabId: number) {
    const attach = await attachTab(port, token, tabId);
    const cdp = createCdpClient(attach.cdpUrl);
    openSockets.push(cdp.ws);
    await cdp.ready;
    await cdp.send("Target.setAutoAttach", {
      autoAttach: true,
      waitForDebuggerOnStart: false,
      flatten: true,
    });
    const rootSessionId = cdp.events.find((e) => e.method === "Target.attachedToTarget")!
      .params.sessionId as string;
    return { cdp, rootSessionId, cdpToken: attach.cdpToken };
  }

  it("enforces Origin & token auth and isolates Scoped CDP to the requested tab", async () => {
    const token = "test-secret-token-1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      heartbeatIntervalMs: 60_000,
    });

    // 1. Rejects non-extension Origin on /ext
    await expect(
      waitForOpen(
        new WebSocket(`ws://127.0.0.1:${relay.port}/ext?token=${token}`, {
          headers: { origin: "https://evil.example" },
        }),
      ),
    ).rejects.toThrow();

    // 2. Rejects cross-origin web page on CDP endpoint
    await expect(
      waitForOpen(
        new WebSocket(buildScopedCdpUrl("127.0.0.1", relay.port, token, 101), {
          headers: { origin: "https://evil.example" },
        }),
      ),
    ).rejects.toThrow();

    // 3. Connects mock Chrome extension with chrome-extension:// Origin
    const extWs = new WebSocket(`ws://127.0.0.1:${relay.port}/ext?token=${token}`, {
      headers: { origin: "chrome-extension://mockextensionid123" },
    });
    openSockets.push(extWs);
    await waitForOpen(extWs);

    const attachedTabs = new Set<number>();
    const receivedCommands: Array<{ tabId: number; sessionId?: string; method: string; params?: any }> = [];
    let closedTabCount = 0;

    const sendExt = (msg: ExtToRelayMessage) => extWs.send(JSON.stringify(msg));

    extWs.on("message", (raw) => {
      const msg = JSON.parse(raw.toString("utf8")) as RelayToExtMessage;
      if (msg.type === "ping") {
        sendExt({ type: "pong", ts: msg.ts });
        return;
      }
      if (msg.type === "rpc.request") {
        if (msg.method === "debugger.attach") {
          const tabId = Number(msg.params?.tabId);
          attachedTabs.add(tabId);
          sendExt({
            type: "rpc.response",
            id: msg.id,
            ok: true,
            result: {
              tabId,
              targetInfo: {
                targetId: `tab-${tabId}`,
                type: "page",
                title: tabId === 101 ? "Local App" : tabId === 303 ? "OAuth Popup" : "Secret Bank",
                url:
                  tabId === 101
                    ? "http://localhost:3000"
                    : tabId === 303
                      ? "https://oauth.example/login"
                      : "https://bank.example",
                attached: true,
                canAccessOpener: false,
              },
            },
          });
          return;
        }
        if (msg.method === "debugger.sendCommand") {
          const tabId = Number(msg.params?.tabId);
          const sessionId = typeof msg.params?.sessionId === "string" ? msg.params.sessionId : undefined;
          const method = String(msg.params?.method);
          receivedCommands.push({ tabId, sessionId, method, params: msg.params?.params });
          sendExt({
            type: "rpc.response",
            id: msg.id,
            ok: true,
            result:
              method === "Runtime.evaluate"
                ? { result: { type: "string", value: sessionId ? `child:${sessionId}` : `root:${tabId}` } }
                : {},
          });
          return;
        }
        if (msg.method === "tab.close") {
          closedTabCount += 1;
          sendExt({ type: "rpc.response", id: msg.id, ok: true, result: { closed: true } });
        }
      }
    });

    const mockTabs: TabInfo[] = [
      {
        tabId: 101,
        windowId: 1,
        index: 0,
        title: "Local App",
        url: "http://localhost:3000",
        active: true,
        pinned: false,
        incognito: false,
        attached: false,
        allowed: false,
        restricted: false,
      },
      {
        tabId: 202,
        windowId: 1,
        index: 1,
        title: "Secret Bank",
        url: "https://bank.example",
        active: false,
        pinned: false,
        incognito: false,
        attached: false,
        allowed: false,
        restricted: false,
      },
    ];

    sendExt({
      type: "hello",
      extensionId: "mockextensionid123",
      version: "0.2.0",
      browserProduct: "Chrome/158.0.8127.36",
      userAgent: "Mozilla/5.0 Chrome/158.0.8127.36",
      authMode: "on-demand",
      blockedDomains: [],
      idleDetachMinutes: 10,
    });
    sendExt({ type: "tabs.sync", tabs: mockTabs });

    // Wait briefly for relay to ingest tabs.sync
    await new Promise((r) => setTimeout(r, 30));

    // Attach tab 101 via API and verify it mints a short-lived per-tab capability token (not master token)
    const attachRes = await fetch(`http://127.0.0.1:${relay.port}/api/tabs/101/attach`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(attachRes.status).toBe(200);
    const attachBody = (await attachRes.json()) as { cdpToken: string; cdpUrl: string };
    expect(attachBody.cdpToken).toMatch(/^cap_/);
    expect(attachBody.cdpToken).not.toBe(token);

    // Capability token for tab 101 must NOT access tab 202 or /api/tabs
    await expect(
      waitForOpen(new WebSocket(buildScopedCdpUrl("127.0.0.1", relay.port, attachBody.cdpToken, 202))),
    ).rejects.toThrow();
    const apiWithCap = await fetch(`http://127.0.0.1:${relay.port}/api/tabs`, {
      headers: { Authorization: `Bearer ${attachBody.cdpToken}` },
    });
    expect(apiWithCap.status).toBe(401);

    // Verify /api/tabs with master token
    const apiRes = await fetch(`http://127.0.0.1:${relay.port}/api/tabs`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(apiRes.status).toBe(200);
    const apiBody = (await apiRes.json()) as { tabs: TabInfo[] };
    expect(apiBody.tabs).toHaveLength(2);

    // Connect scoped CDP client ONLY to tab 101 using the short-lived capability token
    const cdp = createCdpClient(attachBody.cdpUrl);
    openSockets.push(cdp.ws);
    await cdp.ready;

    // Browser.getVersion reports the real Chrome version from extension hello
    const ver = await cdp.send("Browser.getVersion");
    expect(ver.product).toBe("Chrome/158.0.8127.36");

    // Target.getTargets must ONLY expose tab-101, never tab-202
    await cdp.send("Target.setDiscoverTargets", { discover: true });
    const targets = await cdp.send("Target.getTargets");
    expect(targets.targetInfos).toHaveLength(1);
    expect(targets.targetInfos[0].targetId).toBe("tab-101");

    // Popup / target="_blank" opened by tab 101 (openerTabId=101) auto-enrolls into scope
    sendExt({
      type: "tab.updated",
      tab: {
        tabId: 303,
        windowId: 1,
        openerTabId: 101,
        index: 2,
        title: "OAuth Popup",
        url: "https://oauth.example/login",
        active: true,
        pinned: false,
        incognito: false,
        attached: false,
        allowed: false,
        restricted: false,
      },
    });
    await new Promise((r) => setTimeout(r, 30));
    const targetsWithPopup = await cdp.send("Target.getTargets");
    expect(targetsWithPopup.targetInfos.map((t: any) => t.targetId)).toEqual(["tab-101", "tab-303"]);
    expect(cdp.events.some((e) => e.method === "Target.targetCreated" && e.params?.targetInfo?.targetId === "tab-303")).toBe(true);

    // Trying to attach to out-of-scope tab-202 must fail
    await expect(cdp.send("Target.attachToTarget", { targetId: "tab-202" })).rejects.toThrow(
      /TAB_NOT_FOUND/,
    );

    // Target.setAutoAttach attaches tab 101 and emits Target.attachedToTarget
    await cdp.send("Target.setAutoAttach", {
      autoAttach: true,
      waitForDebuggerOnStart: false,
      flatten: true,
    });
    expect(attachedTabs.has(101)).toBe(true);
    expect(attachedTabs.has(202)).toBe(false);

    const attachedEvent = cdp.events.find((e) => e.method === "Target.attachedToTarget");
    expect(attachedEvent).toBeDefined();
    const rootSessionId = attachedEvent!.params.sessionId as string;

    // Root session command routes to tab 101 without childSessionId
    const evalRes = await cdp.send(
      "Runtime.evaluate",
      { expression: "document.title" },
      rootSessionId,
    );
    expect(evalRes.result.value).toBe("root:101");

    // Child OOPIF target event from Chrome extension maps to child session route
    sendExt({
      type: "debugger.event",
      tabId: 101,
      method: "Target.attachedToTarget",
      params: {
        sessionId: "chrome-oopif-77",
        targetInfo: {
          targetId: "iframe-77",
          type: "iframe",
          title: "Embed",
          url: "https://iframe.example",
          attached: true,
        },
        waitingForDebugger: false,
      },
    });
    await new Promise((r) => setTimeout(r, 30));

    const childAttachEv = cdp.events.find(
      (e) => e.method === "Target.attachedToTarget" && e.params?.targetInfo?.targetId === "iframe-77",
    );
    expect(childAttachEv).toBeDefined();
    const clientChildSid = childAttachEv!.params.sessionId as string;

    const childEval = await cdp.send(
      "Runtime.evaluate",
      { expression: "location.href" },
      clientChildSid,
    );
    expect(childEval.result.value).toBe("child:chrome-oopif-77");
    expect(
      receivedCommands.some((c) => c.tabId === 101 && c.sessionId === "chrome-oopif-77"),
    ).toBe(true);

    // Browser.close must be intercepted safely without closing any Chrome tab or extension
    await cdp.send("Browser.close");
    await new Promise((r) => setTimeout(r, 30));
    expect(closedTabCount).toBe(0);
    expect(relay.extHub.isExtensionConnected()).toBe(true);
  });

  it("enforces manual-allowlist mode and restricted tabs", async () => {
    const token = "manual-mode-token-9876543210";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });

    const extWs = new WebSocket(`ws://127.0.0.1:${relay.port}/ext?token=${token}`);
    openSockets.push(extWs);
    await waitForOpen(extWs);

    const sendExt = (msg: ExtToRelayMessage) => extWs.send(JSON.stringify(msg));
    sendExt({
      type: "hello",
      extensionId: "test-ext",
      version: "0.1.0",
      authMode: "manual-allowlist",
      blockedDomains: [],
      idleDetachMinutes: 10,
    });
    sendExt({
      type: "tabs.sync",
      tabs: [
        {
          tabId: 10,
          windowId: 1,
          index: 0,
          title: "Unallowed",
          url: "https://example.com",
          active: true,
          pinned: false,
          incognito: false,
          attached: false,
          allowed: false,
          restricted: false,
        },
        {
          tabId: 11,
          windowId: 1,
          index: 1,
          title: "Extensions",
          url: "chrome://extensions",
          active: false,
          pinned: false,
          incognito: false,
          attached: false,
          allowed: true,
          restricted: true,
          restrictedReason: "Browser internal scheme (chrome:)",
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 30));

    const r1 = await fetch(`http://127.0.0.1:${relay.port}/api/tabs/10/attach`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(r1.status).toBe(403);
    expect((await r1.json()) as any).toMatchObject({ errorCode: "TAB_NOT_ALLOWED" });

    const r2 = await fetch(`http://127.0.0.1:${relay.port}/api/tabs/11/attach`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(r2.status).toBe(403);
    expect((await r2.json()) as any).toMatchObject({ errorCode: "TAB_RESTRICTED" });
  });

  it("supports authenticated POST /api/shutdown for hot-restart", async () => {
    let shutdownCalled = false;
    const token = "shutdown_test_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
      onShutdownRequested: () => {
        shutdownCalled = true;
      },
    });

    const unauth = await fetch(`http://127.0.0.1:${relay.port}/api/shutdown`, { method: "POST" });
    expect(unauth.status).toBe(401);
    expect(shutdownCalled).toBe(false);

    const auth = await fetch(`http://127.0.0.1:${relay.port}/api/shutdown`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(auth.status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(shutdownCalled).toBe(true);
  });

  it("refuses to bind a non-loopback host", async () => {
    await expect(
      createRelayServer({
        host: "0.0.0.0",
        port: 0,
        token: "loopback-only-token-1234567890",
        heartbeatIntervalMs: 60_000,
      }),
    ).rejects.toThrow(/loopback/);
  });

  it("normalizes the authorization policy reported by hello and settings.updated", async () => {
    const token = "policy_normalization_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });

    const extWs = new WebSocket(`ws://127.0.0.1:${relay.port}/ext?token=${token}`);
    openSockets.push(extWs);
    await waitForOpen(extWs);
    const sendExt = (msg: ExtToRelayMessage) => extWs.send(JSON.stringify(msg));
    const fetchStatus = async (): Promise<RelayStatus> => {
      const res = await fetch(`http://127.0.0.1:${relay!.port}/api/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return (await res.json()) as RelayStatus;
    };

    sendExt({
      type: "hello",
      extensionId: "policy-ext",
      version: "0.1.0",
      authMode: "yolo" as never,
      blockedDomains: ["   ", " bank.example "] as never,
      idleDetachMinutes: -1,
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(await fetchStatus()).toMatchObject({
      authMode: "on-demand",
      blockedDomains: ["bank.example"],
      idleDetachMinutes: DEFAULT_IDLE_DETACH_MINUTES,
    });

    sendExt({
      type: "settings.updated",
      authMode: "manual-allowlist",
      blockedDomains: ["example.org"],
      idleDetachMinutes: 3,
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(await fetchStatus()).toMatchObject({
      authMode: "manual-allowlist",
      blockedDomains: ["example.org"],
      idleDetachMinutes: 3,
    });
  });

  it("revokes an open scoped CDP connection when the tab is detached", async () => {
    const token = "detach_revocation_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    expect(ext.attachCalls).toEqual([]);

    const { cdp, rootSessionId, cdpToken } = await setupScopedClient(relay.port, token, 101);
    expect(ext.attachCalls).toEqual([101]);
    const before = await cdp.send("Runtime.evaluate", { expression: "document.title" }, rootSessionId);
    expect(before.result.value).toBe("ok:101");
    const commandsBeforeDetach = ext.receivedCommands.length;

    const detachRes = await fetch(`http://127.0.0.1:${relay.port}/api/tabs/101/detach`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(detachRes.status).toBe(200);
    expect(ext.detachCalls).toEqual([101]);

    const closeInfo = await withTimeout(
      cdp.closed,
      1_000,
      "scoped CDP socket stayed open after the tab was detached",
    );
    expect(closeInfo.code).toBe(4403);
    expect(closeInfo.reason).toContain("Authorization revoked");
    expect(cdp.events.some((e) => e.method === "Target.detachedFromTarget")).toBe(true);

    // Nothing is forwarded afterwards, and the detached tab is never silently re-attached.
    await sleep(50);
    expect(ext.receivedCommands.length).toBe(commandsBeforeDetach);
    expect(ext.attachCalls).toEqual([101]);

    // Revocation also invalidates the capability token for brand new connections.
    await expect(
      waitForOpen(new WebSocket(buildScopedCdpUrl("127.0.0.1", relay.port, cdpToken, 101))),
    ).rejects.toThrow();
  });

  it("rejects the next command once the capability grant expires", async () => {
    const token = "cap_expiry_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
      capTokenTtlMs: 40,
      // Keep the idle reaper out of the way: this case asserts the per-message gate.
      idleCheckIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const { cdp, rootSessionId } = await setupScopedClient(relay.port, token, 101);

    // The grant TTL has to actually elapse; there is no side effect to poll for.
    await sleep(80);

    await expect(
      cdp.send("Runtime.evaluate", { expression: "1" }, rootSessionId),
    ).rejects.toThrow(/UNAUTHORIZED/);
    const closeInfo = await withTimeout(
      cdp.closed,
      1_000,
      "scoped CDP socket stayed open after UNAUTHORIZED",
    );
    expect(closeInfo.code).toBe(4403);
  });

  it("reaps expired capability grants and closes idle scoped clients", async () => {
    const token = "cap_reaper_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
      capTokenTtlMs: 30,
      idleCheckIntervalMs: 10,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const attach = await attachTab(relay.port, token, 101);

    const cdp = createCdpClient(attach.cdpUrl);
    openSockets.push(cdp.ws);
    await cdp.ready;

    const closeInfo = await withTimeout(
      cdp.closed,
      2_000,
      "idle reaper did not close the scoped socket of an expired grant",
    );
    expect(closeInfo.code).toBe(4403);
    expect(closeInfo.reason).toContain("CAP_EXPIRED");
  });

  it("re-validates the primary tab's grant on popup-only session commands", async () => {
    const token = "popup_grant_recheck_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
      capTokenTtlMs: 40,
      // Keep the idle reaper out of the way: this case asserts the per-message gate.
      idleCheckIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const { cdp } = await setupScopedClient(relay.port, token, 101);

    ext.send({
      type: "tab.updated",
      tab: makeTab(303, { openerTabId: 101, title: "OAuth Popup", url: "https://oauth.example/login" }),
    });
    await waitUntil(() => ext.attachCalls.includes(303), "the popup to auto-attach");
    const popup = await cdp.send("Target.attachToTarget", { targetId: "tab-303" });
    const popupSessionId = popup.sessionId as string;
    const before = await cdp.send("Runtime.evaluate", { expression: "1" }, popupSessionId);
    expect(before.result.value).toBe("ok:303");

    // The grant that admitted this socket expires while the client only ever talks to the
    // popup; the 30s reaper is disabled, so only the per-message gate can notice.
    await sleep(80);

    await expect(
      cdp.send("Runtime.evaluate", { expression: "1" }, popupSessionId),
    ).rejects.toThrow(/UNAUTHORIZED/);
    const closeInfo = await withTimeout(
      cdp.closed,
      1_000,
      "scoped CDP socket stayed open after the primary tab's grant expired",
    );
    expect(closeInfo.code).toBe(4403);
  });

  it("re-mounts a tab whose capability grant expired instead of reusing the old debugger session", async () => {
    const token = "cap_expiry_remount_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
      capTokenTtlMs: 30,
      idleCheckIntervalMs: 10,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const attach = await attachTab(relay.port, token, 101);
    expect(ext.attachCalls).toEqual([101]);

    const cdp = createCdpClient(attach.cdpUrl);
    openSockets.push(cdp.ws);
    await cdp.ready;
    await withTimeout(
      cdp.closed,
      2_000,
      "idle reaper did not close the scoped socket of an expired grant",
    );

    // Expiry is a full revocation: the mount is gone and Chrome is asked to detach, so the
    // debugger session cannot outlive the grant.
    await waitUntil(() => ext.detachCalls.includes(101), "the relay to detach the expired tab");
    const statusRes = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(((await statusRes.json()) as RelayStatus).attachedTabIds).toEqual([]);

    // Re-attaching must mount the tab again rather than reusing the still-open session.
    await attachTab(relay.port, token, 101);
    expect(ext.attachCalls).toEqual([101, 101]);
  });

  it("stops forwarding debugger events to a socket whose authorization was revoked", async () => {
    const token = "revoked_events_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const { cdp, rootSessionId } = await setupScopedClient(relay.port, token, 101);

    await cdp.send("Runtime.evaluate", { expression: "1" }, rootSessionId);
    ext.send({
      type: "debugger.event",
      tabId: 101,
      method: "Runtime.consoleAPICalled",
      params: { type: "log" },
    });
    await waitUntil(
      () => cdp.events.some((e) => e.method === "Runtime.consoleAPICalled"),
      "the debugger event to be forwarded",
    );

    const detachRes = await fetch(`http://127.0.0.1:${relay.port}/api/tabs/101/detach`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(detachRes.status).toBe(200);
    await withTimeout(cdp.closed, 1_000, "scoped CDP socket stayed open after the tab was detached");

    const eventsAtRevocation = cdp.events.length;
    ext.send({
      type: "debugger.event",
      tabId: 101,
      method: "Runtime.consoleAPICalled",
      params: { type: "warning" },
    });
    // Negative assertion: nothing can be awaited here, so a bounded window is the only check.
    await sleep(50);
    expect(cdp.events.length).toBe(eventsAtRevocation);
  });

  it("closes scoped CDP clients when chrome.debugger detaches", async () => {
    const token = "debugger_detached_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const { cdp } = await setupScopedClient(relay.port, token, 101);

    ext.send({ type: "debugger.detached", tabId: 101, reason: "canceled_by_user" });

    const closeInfo = await withTimeout(
      cdp.closed,
      1_000,
      "scoped CDP socket stayed open after chrome.debugger detached",
    );
    expect(closeInfo.code).toBe(4403);

    const statusRes = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(((await statusRes.json()) as RelayStatus).attachedTabIds).toEqual([]);
  });

  it("drops a popup that navigated to a blocked domain and keeps the primary tab usable", async () => {
    const token = "restricted_navigation_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const { cdp, rootSessionId } = await setupScopedClient(relay.port, token, 101);

    // A popup opened by the authorized tab joins the scope and is drivable.
    ext.send({
      type: "tab.updated",
      tab: makeTab(303, { openerTabId: 101, title: "OAuth Popup", url: "https://oauth.example/login" }),
    });
    await waitUntil(() => ext.attachCalls.includes(303), "the popup to auto-attach");
    const popup = await cdp.send("Target.attachToTarget", { targetId: "tab-303" });
    const popupSessionId = popup.sessionId as string;
    const popupEval = await cdp.send(
      "Runtime.evaluate",
      { expression: "location.href" },
      popupSessionId,
    );
    expect(popupEval.result.value).toBe("ok:303");
    const commandsBeforeNavigation = ext.receivedCommands.length;

    // The popup navigates into the blocklist: it leaves the scope instead of staying drivable.
    ext.send({
      type: "tab.updated",
      tab: makeTab(303, {
        openerTabId: 101,
        title: "Secret Bank",
        url: "https://bank.example/login",
        restricted: true,
        restrictedReason: "Blocked domain (bank.example)",
      }),
    });
    await waitUntil(
      () =>
        cdp.events.some(
          (e) => e.method === "Target.detachedFromTarget" && e.params?.targetId === "tab-303",
        ),
      "the revoked popup to be detached",
    );

    await expect(
      cdp.send("Runtime.evaluate", { expression: "1" }, popupSessionId),
    ).rejects.toThrow(/DEBUGGER_DETACHED|TAB_NOT_ALLOWED/);
    expect(
      cdp.events.some(
        (e) => e.method === "Target.detachedFromTarget" && e.params?.targetId === "tab-303",
      ),
    ).toBe(true);
    expect(ext.receivedCommands.slice(commandsBeforeNavigation).some((c) => c.tabId === 303)).toBe(
      false,
    );
    // Only the popup lost its grant: the primary tab keeps working.
    expect(cdp.closeInfo).toBeNull();
    const primaryEval = await cdp.send(
      "Runtime.evaluate",
      { expression: "document.title" },
      rootSessionId,
    );
    expect(primaryEval.result.value).toBe("ok:101");
  });

  it("does not implicitly re-attach a detached tab on root commands", async () => {
    const token = "no_implicit_reattach_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);

    // Master-token handshake on a scoped URL: no capability grant, mount state decides.
    const cdp = createCdpClient(buildScopedCdpUrl("127.0.0.1", relay.port, token, 101));
    openSockets.push(cdp.ws);
    await cdp.ready;

    await expect(cdp.send("Runtime.evaluate", { expression: "1" })).rejects.toThrow(
      /DEBUGGER_DETACHED/,
    );
    expect(ext.attachCalls).toEqual([]);
    expect(ext.receivedCommands).toEqual([]);
  });
  it("heals a stale mount when the extension reports the debugger is gone", async () => {
    const token = "stale_mount_self_heal_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })], {
      commandError: {
        errorCode: "DEBUGGER_DETACHED",
        errorMessage: "Debugger is not attached to this tab.",
      },
    });
    openSockets.push(ext.ws);
    const attach = await attachTab(relay.port, token, 101);
    const cdp = createCdpClient(buildScopedCdpUrl("127.0.0.1", relay.port, attach.cdpToken, 101));
    openSockets.push(cdp.ws);
    await cdp.ready;
    await expect(cdp.send("Runtime.evaluate", { expression: "1" })).rejects.toThrow();
    // Chrome dropped the session without firing onDetach, so the failed command is the only
    // signal: the relay must drop its cached mount and the grant that came with it, which
    // ends the scoped socket with the reason the agent needs to see.
    const closeInfo = await cdp.closed;
    expect(closeInfo.code).toBe(4403);
    expect(closeInfo.reason).toContain("DEBUGGER_DETACHED");
    const statusRes = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(((await statusRes.json()) as RelayStatus).attachedTabIds).not.toContain(101);
    const revoked = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${attach.cdpToken}` },
    });
    expect(revoked.status).toBe(401);
    // With the mount forgotten, re-attaching actually reaches the extension again.
    await attachTab(relay.port, token, 101);
    expect(ext.attachCalls).toEqual([101, 101]);
  });

  it("refuses Target.createTarget for a tab-scoped client but keeps the global scope working", async () => {
    const token = "create_target_scope_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);

    const attach = await attachTab(relay.port, token, 101);
    const scoped = createCdpClient(attach.cdpUrl);
    openSockets.push(scoped.ws);
    await scoped.ready;

    // A tab-scoped grant must never widen itself by opening a brand new tab.
    await expect(
      scoped.send("Target.createTarget", { url: "https://example.com" }),
    ).rejects.toThrow(/TAB_NOT_ALLOWED/);
    expect(ext.createCalls).toEqual([]);

    // The global scope (/cdp/<token>/all) keeps the previous behaviour.
    const globalUrl = `ws://127.0.0.1:${relay.port}/cdp/${token}/all`;
    const global = createCdpClient(globalUrl);
    openSockets.push(global.ws);
    await global.ready;
    const created = await global.send("Target.createTarget", { url: "https://example.com" });
    expect(created.targetId).toBe("tab-900");
    expect(ext.createCalls).toEqual(["https://example.com"]);
  });

  it("applies the per-tab authorization gate to the global CDP scope too", async () => {
    const token = "global_scope_gate_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(
      relay.port,
      token,
      [makeTab(101, { allowed: true, active: true }), makeTab(202, { title: "Unlisted" })],
      { authMode: "manual-allowlist" },
    );
    openSockets.push(ext.ws);

    const global = createCdpClient(`ws://127.0.0.1:${relay.port}/cdp/${token}/all`);
    openSockets.push(global.ws);
    await global.ready;

    // The global scope carries no per-tab grant, yet the relay must still refuse a tab the
    // policy forbids instead of leaving only the extension's own re-check in the way.
    await expect(global.send("Target.getTargetInfo", { targetId: "tab-202" })).rejects.toThrow(
      /TAB_NOT_ALLOWED/,
    );

    // The tab the user allowed stays readable, so the gate is not a blanket refusal.
    const allowed = await global.send("Target.getTargetInfo", { targetId: "tab-101" });
    expect(allowed.targetInfo.targetId).toBe("tab-101");
  });

  it("keeps restricted popups out of scope and out of target discovery", async () => {
    const token = "restricted_popup_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);

    const { cdp } = await setupScopedClient(relay.port, token, 101);
    await cdp.send("Target.setDiscoverTargets", { discover: true });

    // Opened by the in-scope tab, but it hits the blocked-domain list: it must not enroll.
    ext.send({
      type: "tab.updated",
      tab: makeTab(555, {
        openerTabId: 101,
        title: "Secret Bank",
        url: "https://bank.example/login",
        restricted: true,
        restrictedReason: "Blocked domain (bank.example)",
      }),
    });
    await waitUntil(() => relay!.extHub.getTab(555) !== undefined, "the restricted popup to arrive");

    expect(
      cdp.events.some(
        (e) => e.method === "Target.targetCreated" && e.params?.targetInfo?.targetId === "tab-555",
      ),
    ).toBe(false);
    const targets = await cdp.send("Target.getTargets");
    expect(targets.targetInfos.map((t: any) => t.targetId)).toEqual(["tab-101"]);
    await expect(cdp.send("Target.attachToTarget", { targetId: "tab-555" })).rejects.toThrow(
      /TAB_NOT_FOUND/,
    );
    expect(ext.attachCalls).toEqual([101]);
  });

  it("auto-attaches a popup whose opener is first learned from a later tab.updated", async () => {
    const token = "popup_late_opener_token_1234567";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);

    const { cdp } = await setupScopedClient(relay.port, token, 101);
    expect(ext.attachCalls).toEqual([101]);

    // Chrome often reports the popup before it knows its openerTabId.
    ext.send({
      type: "tab.updated",
      tab: makeTab(777, { title: "OAuth Popup", url: "https://oauth.example/login" }),
    });
    await waitUntil(() => relay!.extHub.getTab(777) !== undefined, "the popup to be ingested");
    expect(ext.attachCalls).toEqual([101]);

    ext.send({
      type: "tab.updated",
      tab: makeTab(777, {
        openerTabId: 101,
        title: "OAuth Popup",
        url: "https://oauth.example/login",
      }),
    });
    await waitUntil(() => ext.attachCalls.includes(777), "the popup to auto-attach");

    expect(ext.attachCalls).toContain(777);
    expect(
      cdp.events.some(
        (e) =>
          e.method === "Target.attachedToTarget" && e.params?.targetInfo?.targetId === "tab-777",
      ),
    ).toBe(true);
  });

  it("announces a discovered target exactly once despite the duplicate first appearance", async () => {
    const token = "announce_once_token_1234567890";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);

    const attach = await attachTab(relay.port, token, 101);
    const cdp = createCdpClient(attach.cdpUrl);
    openSockets.push(cdp.ws);
    await cdp.ready;
    await cdp.send("Target.setDiscoverTargets", { discover: true });

    // ExtHub emits tabCreated + tabUpdated for a tab's first appearance.
    ext.send({
      type: "tab.updated",
      tab: makeTab(303, {
        openerTabId: 101,
        title: "OAuth Popup",
        url: "https://oauth.example/login",
      }),
    });
    // Both emissions happen synchronously in the same message handler, so once the target is
    // announced the duplicate has already been processed.
    await waitUntil(
      () =>
        cdp.events.some(
          (e) => e.method === "Target.targetCreated" && e.params?.targetInfo?.targetId === "tab-303",
        ),
      "the popup target to be announced",
    );

    const popupEvents = cdp.events.filter((e) => e.params?.targetInfo?.targetId === "tab-303");
    expect(popupEvents.filter((e) => e.method === "Target.targetCreated")).toHaveLength(1);
    expect(popupEvents.filter((e) => e.method === "Target.targetInfoChanged")).toHaveLength(0);
  });
it("revokes an attached tab when it navigates to a blocked domain", async () => {
    const token = "navigation_revocation_token_1234567";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);

    const { cdp, rootSessionId, cdpToken } = await setupScopedClient(relay.port, token, 101);
    const before = await cdp.send("Runtime.evaluate", { expression: "document.title" }, rootSessionId);
    expect(before.result.value).toBe("ok:101");
    const commandsBeforeNavigation = ext.receivedCommands.length;

    // Chrome reports the navigation after the tab was already authorized and mounted.
    ext.send({
      type: "tab.updated",
      tab: makeTab(101, {
        active: true,
        attached: true,
        url: "https://bank.example/login",
        restricted: true,
        restrictedReason: "Blocked domain (bank.example)",
      }),
    });

    const closeInfo = await withTimeout(
      cdp.closed,
      1_000,
      "scoped CDP socket stayed open after the tab navigated to a blocked domain",
    );
    expect(closeInfo.code).toBe(4403);
    expect(closeInfo.reason).toContain("TAB_RESTRICTED");
    expect(cdp.events.some((e) => e.method === "Target.detachedFromTarget")).toBe(true);

    // The relay also asks Chrome to unmount, so the debugger session cannot outlive the grant.
    await waitUntil(() => ext.detachCalls.includes(101), "the relay to detach the revoked tab");

    const statusRes = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(((await statusRes.json()) as RelayStatus).attachedTabIds).toEqual([]);

    await sleep(50);
    expect(ext.receivedCommands.length).toBe(commandsBeforeNavigation);

    // The capability token minted before the navigation is gone with the grant.
    await expect(
      waitForOpen(new WebSocket(buildScopedCdpUrl("127.0.0.1", relay.port, cdpToken, 101))),
    ).rejects.toThrow();
  });

  it("revokes attached tabs when the allowlist policy tightens", async () => {
    const token = "policy_tightening_token_1234567";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(
      relay.port,
      token,
      [makeTab(101, { active: true }), makeTab(202, { allowed: true, title: "Allowed App" })],
      { authMode: "on-demand" },
    );
    openSockets.push(ext.ws);

    // Both tabs mount happily while the policy is on-demand.
    const { cdp: unlisted } = await setupScopedClient(relay.port, token, 101);
    const { cdp: listed, rootSessionId: listedSession } = await setupScopedClient(
      relay.port,
      token,
      202,
    );
    const commandsBeforeTightening = ext.receivedCommands.length;

    // The user switches to manual-allowlist: only tab 202 was ever allowed.
    ext.send({
      type: "settings.updated",
      authMode: "manual-allowlist",
      blockedDomains: [],
      idleDetachMinutes: 10,
    });

    const closeInfo = await withTimeout(
      unlisted.closed,
      1_000,
      "scoped CDP socket stayed open after the allowlist policy tightened",
    );
    expect(closeInfo.code).toBe(4403);
    expect(closeInfo.reason).toContain("TAB_NOT_ALLOWED");
    await waitUntil(() => ext.detachCalls.includes(101), "the relay to detach the unlisted tab");
    expect(ext.detachCalls).not.toContain(202);

    const statusRes = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const status = (await statusRes.json()) as RelayStatus;
    expect(status.authMode).toBe("manual-allowlist");
    expect(status.attachedTabIds).toEqual([202]);

    await sleep(50);
    expect(unlisted.closeInfo).not.toBeNull();
    expect(ext.receivedCommands.slice(commandsBeforeTightening).some((c) => c.tabId === 101)).toBe(
      false,
    );

    // The tab the user did allow keeps working across the policy change.
    expect(listed.closeInfo).toBeNull();
    const stillAllowed = await listed.send(
      "Runtime.evaluate",
      { expression: "document.title" },
      listedSession,
    );
    expect(stillAllowed.result.value).toBe("ok:202");
  });
it("revokes attached tabs when the blocklist tightens", async () => {
    const token = "blocklist_tightening_token_1234567";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });
    const ext = await createMockExtension(relay.port, token, [makeTab(101, { active: true })]);
    openSockets.push(ext.ws);
    const { cdp } = await setupScopedClient(relay.port, token, 101);

    // The user adds the mounted site to the blocklist. The extension re-syncs every tab with
    // freshly computed restriction flags, which is how the tightening reaches the relay.
    ext.send({
      type: "settings.updated",
      authMode: "on-demand",
      blockedDomains: ["localhost"],
      idleDetachMinutes: 10,
    });
    ext.send({
      type: "tabs.sync",
      tabs: [
        makeTab(101, {
          active: true,
          attached: true,
          restricted: true,
          restrictedReason: "Blocked domain (localhost)",
        }),
      ],
    });

    const closeInfo = await withTimeout(
      cdp.closed,
      1_000,
      "scoped CDP socket stayed open after the blocklist grew",
    );
    expect(closeInfo.code).toBe(4403);
    expect(closeInfo.reason).toContain("TAB_RESTRICTED");
    await waitUntil(() => ext.detachCalls.includes(101), "the relay to detach the blocked tab");

    const statusRes = await fetch(`http://127.0.0.1:${relay.port}/api/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(((await statusRes.json()) as RelayStatus).attachedTabIds).toEqual([]);
  });
});

