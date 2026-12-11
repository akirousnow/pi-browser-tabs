import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SETTINGS_KEY = "pi_browser_tabs_settings_v1";
const SESSION_KEY = "pi_browser_tabs_session_v1";

interface RpcResponse {
  type: "rpc.response";
  id: number;
  ok: boolean;
  result?: any;
  errorCode?: string;
  errorMessage?: string;
}

let sent: any[] = [];

/**
 * Minimal Chrome WebSocket stand-in: the extension only uses addEventListener/send/close and
 * the static OPEN constant, so the fake can drive "open" and "message" from the test.
 */
class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  url: string;
  private listeners = new Map<string, Array<(ev: any) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  addEventListener(type: string, fn: (ev: any) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }

  send(raw: string): void {
    sent.push(JSON.parse(raw));
  }

  close(): void {
    this.readyState = 3;
  }

  emit(type: string, ev: any = {}): void {
    if (type === "open") this.readyState = FakeWebSocket.OPEN;
    for (const fn of this.listeners.get(type) ?? []) fn(ev);
  }
}

async function waitFor(predicate: () => boolean, message: string, ms = 2_000): Promise<void> {
  const startedAt = Date.now();
  while (!predicate()) {
    if (Date.now() - startedAt > ms) throw new Error(`Timed out waiting for ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function createFakeChrome(
  authMode: "on-demand" | "manual-allowlist",
  token: string,
  blockedDomains: string[] = [],
) {
  const sessionWrites: any[] = [];
  const createdTab = {
    id: 42,
    windowId: 1,
    index: 0,
    title: "New Tab",
    url: "https://example.com",
    active: false,
    pinned: false,
    incognito: false,
  };

  const chrome = {
    runtime: {
      id: "fake-extension-id",
      onMessage: { addListener: vi.fn() },
      onInstalled: { addListener: vi.fn() },
      onStartup: { addListener: vi.fn() },
      sendMessage: vi.fn(),
    },
    tabs: {
      query: vi.fn(async () => []),
      get: vi.fn(async (tabId: number) => ({ ...createdTab, id: tabId })),
      create: vi.fn(async () => createdTab),
      update: vi.fn(),
      remove: vi.fn(),
      onCreated: { addListener: vi.fn() },
      onUpdated: { addListener: vi.fn() },
      onRemoved: { addListener: vi.fn() },
      onActivated: { addListener: vi.fn() },
    },
    windows: { update: vi.fn() },
    debugger: {
      getTargets: vi.fn(async () => []),
      attach: vi.fn(async () => {}),
      detach: vi.fn(async () => {}),
      sendCommand: vi.fn(async () => ({})),
      onEvent: { addListener: vi.fn() },
      onDetach: { addListener: vi.fn() },
    },
    alarms: { create: vi.fn(async () => {}), onAlarm: { addListener: vi.fn() } },
    action: { setBadgeText: vi.fn(), setBadgeBackgroundColor: vi.fn() },
    contextMenus: { removeAll: vi.fn(), create: vi.fn(), onClicked: { addListener: vi.fn() } },
    storage: {
      local: {
        get: vi.fn(async () => ({
          [SETTINGS_KEY]: {
            host: "127.0.0.1",
            port: 19222,
            token,
            enabled: true,
            authMode,
            blockedDomains,
            idleDetachMinutes: 10,
          },
        })),
        set: vi.fn(async () => {}),
      },
      session: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async (obj: any) => {
          sessionWrites.push(obj);
        }),
      },
    },
  };

  return { chrome, sessionWrites };
}

/** Load a fresh background service worker module wired to the fake Chrome + WebSocket. */
async function bootExtension(
  authMode: "on-demand" | "manual-allowlist",
  options: { blockedDomains?: string[] } = {},
) {
  const token = `relay-token-${authMode}`;
  const { chrome, sessionWrites } = createFakeChrome(authMode, token, options.blockedDomains);
  sent = [];
  vi.stubGlobal("chrome", chrome);
  vi.stubGlobal("WebSocket", FakeWebSocket);

  await import("./background.js");

  await waitFor(
    () => FakeWebSocket.instances.some((socket) => socket.url.includes(token)),
    "the extension to open its relay socket",
  );
  const socket = FakeWebSocket.instances.find((s) => s.url.includes(token))!;
  socket.emit("open");
  await waitFor(() => sent.some((msg) => msg.type === "hello"), "the hello handshake");

  const rpc = (id: number, method: string, params?: Record<string, unknown>) => {
    socket.emit("message", {
      data: JSON.stringify({ type: "rpc.request", id, method, params }),
    });
  };

  return { chrome, sessionWrites, socket, rpc };
}

async function waitForResponse(id: number): Promise<RpcResponse> {
  await waitFor(
    () => sent.some((msg) => msg.type === "rpc.response" && msg.id === id),
    `rpc response ${id}`,
  );
  return sent.find((msg) => msg.type === "rpc.response" && msg.id === id) as RpcResponse;
}

describe("chrome-extension background tab.create authorization", () => {
  beforeEach(() => {
    vi.resetModules();
    FakeWebSocket.instances = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    FakeWebSocket.instances = [];
  });

  it("never auto-allows a relay-created tab in manual-allowlist mode", async () => {
    const { chrome, sessionWrites, rpc } = await bootExtension("manual-allowlist");

    rpc(1, "tab.create", { url: "https://example.com", active: false });
    const created = await waitForResponse(1);
    expect(created.ok).toBe(true);
    expect(created.result.tabId).toBe(42);
    expect(created.result.allowed).toBe(false);
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: "https://example.com", active: false });

    // Only the user may authorize a tab: nothing persisted tab 42 into the allowlist.
    expect(
      sessionWrites.some((write) =>
        ((write[SESSION_KEY]?.allowedTabIds ?? []) as number[]).includes(42),
      ),
    ).toBe(false);

    // The created tab therefore stays unauthorized until the user allows it explicitly.
    rpc(2, "debugger.attach", { tabId: 42 });
    const attach = await waitForResponse(2);
    expect(attach.ok).toBe(false);
    expect(attach.errorCode).toBe("TAB_NOT_ALLOWED");
    expect(chrome.debugger.attach).not.toHaveBeenCalled();
  });

  it("keeps on-demand mode unchanged for relay-created tabs", async () => {
    const { chrome, sessionWrites, rpc } = await bootExtension("on-demand");

    rpc(1, "tab.create", { url: "https://example.com", active: false });
    const created = await waitForResponse(1);
    expect(created.ok).toBe(true);
    expect(created.result.allowed).toBe(false);
    expect(
      sessionWrites.some((write) =>
        ((write[SESSION_KEY]?.allowedTabIds ?? []) as number[]).includes(42),
      ),
    ).toBe(false);

    // on-demand mode authorizes on mount, so the same tab stays attachable.
    rpc(2, "debugger.attach", { tabId: 42 });
    const attach = await waitForResponse(2);
    expect(attach.ok).toBe(true);
    expect(chrome.debugger.attach).toHaveBeenCalledWith({ tabId: 42 }, "1.3");
  });
});

describe("chrome-extension background command forwarding authorization", () => {
  beforeEach(() => {
    vi.resetModules();
    FakeWebSocket.instances = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    FakeWebSocket.instances = [];
  });

  /** Make chrome.tabs.get report a live tab whose URL the gate has to re-evaluate. */
  function reportTab(chrome: any, url: string): void {
    chrome.tabs.get.mockImplementation(async (tabId: number) => ({
      id: tabId,
      windowId: 1,
      index: 0,
      title: "Live Tab",
      url,
      active: true,
      pinned: false,
      incognito: false,
    }));
  }

  it("refuses to forward a command once the tab navigated onto the blocklist", async () => {
    const { chrome, rpc } = await bootExtension("on-demand", { blockedDomains: ["bank.example"] });
    reportTab(chrome, "https://bank.example/login");

    rpc(1, "debugger.sendCommand", {
      tabId: 101,
      method: "Runtime.evaluate",
      params: { expression: "document.cookie" },
    });
    const response = await waitForResponse(1);

    expect(response.ok).toBe(false);
    expect(response.errorCode).toBe("TAB_RESTRICTED");
    expect(response.errorMessage).toContain("bank.example");
    // Nothing reached Chrome, and the mount is dropped so the relay sees debugger.detached.
    expect(chrome.debugger.sendCommand).not.toHaveBeenCalled();
    expect(chrome.debugger.detach).toHaveBeenCalledWith({ tabId: 101 });
  });

  it("refuses to forward a command to a tab the user never allowed in manual-allowlist mode", async () => {
    const { chrome, rpc } = await bootExtension("manual-allowlist");
    reportTab(chrome, "https://example.com/dashboard");

    rpc(1, "debugger.sendCommand", { tabId: 303, method: "Runtime.evaluate", params: {} });
    const response = await waitForResponse(1);

    expect(response.ok).toBe(false);
    expect(response.errorCode).toBe("TAB_NOT_ALLOWED");
    expect(chrome.debugger.sendCommand).not.toHaveBeenCalled();
    expect(chrome.debugger.detach).toHaveBeenCalledWith({ tabId: 303 });
  });

  it("keeps forwarding commands for an unrestricted tab in on-demand mode", async () => {
    const { chrome, rpc } = await bootExtension("on-demand", { blockedDomains: ["bank.example"] });
    reportTab(chrome, "https://github.com/pi-browser-tabs");

    rpc(1, "debugger.sendCommand", {
      tabId: 101,
      method: "Runtime.evaluate",
      params: { expression: "1 + 1" },
    });
    const response = await waitForResponse(1);

    expect(response.ok).toBe(true);
    expect(chrome.debugger.sendCommand).toHaveBeenCalledWith(
      { tabId: 101 },
      "Runtime.evaluate",
      { expression: "1 + 1" },
    );
    expect(chrome.debugger.detach).not.toHaveBeenCalled();
  });

  it("tells the relay the mount is gone when Chrome dropped the debugger session", async () => {
    const { chrome, sessionWrites, rpc } = await bootExtension("on-demand");
    reportTab(chrome, "https://github.com/pi-browser-tabs");
    rpc(1, "debugger.attach", { tabId: 101 });
    expect((await waitForResponse(1)).ok).toBe(true);
    // Chrome can drop a session without firing onDetach (MV3 workers are suspended at will),
    // so a failing sendCommand is the only evidence the mount no longer exists.
    chrome.debugger.sendCommand.mockRejectedValue(
      new Error("Debugger is not attached to this tab."),
    );
    rpc(2, "debugger.sendCommand", { tabId: 101, method: "Runtime.evaluate", params: {} });
    const response = await waitForResponse(2);
    expect(response.ok).toBe(false);
    expect(response.errorCode).toBe("DEBUGGER_DETACHED");
    expect(sent.some((msg) => msg.type === "debugger.detached" && msg.tabId === 101)).toBe(true);
    expect(sent.some((msg) => msg.type === "tab.updated" && msg.tab?.tabId === 101)).toBe(true);
    const lastSession = sessionWrites.at(-1)?.[SESSION_KEY] ?? {};
    expect(lastSession.attachedTabIds ?? []).not.toContain(101);
  });
  it("reports TAB_NOT_FOUND instead of forwarding when the tab is already gone", async () => {
    const { chrome, rpc } = await bootExtension("on-demand");
    chrome.tabs.get.mockRejectedValue(new Error("No tab with id: 404."));

    rpc(1, "debugger.sendCommand", { tabId: 404, method: "Runtime.evaluate", params: {} });
    const response = await waitForResponse(1);

    expect(response.ok).toBe(false);
    expect(response.errorCode).toBe("TAB_NOT_FOUND");
    expect(chrome.debugger.sendCommand).not.toHaveBeenCalled();
  });
});
