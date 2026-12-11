import { describe, expect, it, vi } from "vitest";
import type { TabInfo } from "@pi-browser-tabs/protocol";
import { CdpError, type CdpSession } from "./cdp.js";
import { GatewayError, type RelayGateway } from "./gateway.js";
import type { ToolContent } from "./tools.js";
import {
  toolListTabs,
  toolReadTabText,
  toolRelayStatus,
  toolResolveTab,
  toolScreenshot,
} from "./tools.js";

/** Narrow a tool result item to its text payload. */
function text(item: ToolContent | undefined): string {
  return (item as { text: string }).text;
}

function tab(overrides: Partial<TabInfo> & { tabId: number }): TabInfo {
  return {
    windowId: 1,
    index: 0,
    title: "Untitled",
    url: "https://example.com/",
    active: false,
    pinned: false,
    incognito: false,
    attached: false,
    allowed: true,
    restricted: false,
    ...overrides,
  };
}

const dashboard = tab({
  tabId: 142,
  title: "App Dashboard",
  url: "https://app.example.com/dashboard",
  active: true,
  lastActiveAt: 2_000,
});

const docs = tab({
  tabId: 143,
  title: "Docs",
  url: "https://docs.example.com/guide",
  lastActiveAt: 1_000,
});

function fakeSession(handler: (method: string, params?: Record<string, unknown>) => unknown) {
  const close = vi.fn();
  const send = vi.fn(async (method: string, params?: Record<string, unknown>) => handler(method, params));
  const session: CdpSession = { send: send as CdpSession["send"], close };
  return { session, send, close };
}

function fakeGateway(overrides: Partial<RelayGateway> = {}): RelayGateway & {
  openCdp: ReturnType<typeof vi.fn>;
} {
  const gateway: RelayGateway = {
    relayStatus: vi.fn(async () => ({
      running: true,
      host: "127.0.0.1",
      port: 19222,
      protocolVersion: "1.0.0",
      extensionConnected: true,
      tabCount: 2,
      configPath: "/tmp/config.json",
    })),
    listTabs: vi.fn(async () => [dashboard, docs]),
    attachTab: vi.fn(async (tabId: number) => ({
      ok: true as const,
      tab: [dashboard, docs].find((t) => t.tabId === tabId),
      cdpToken: "cap_abc123",
      cdpTokenExpiresAt: 1_700_000_000_000,
      cdpUrl: `ws://127.0.0.1:19222/cdp/cap_abc123/tab/${tabId}`,
    })),
    detachTab: vi.fn(async () => true),
    openCdp: vi.fn(async () => fakeSession(() => ({})).session),
    relayAddress: () => ({ host: "127.0.0.1", port: 19222 }),
    ...overrides,
  };
  return gateway as RelayGateway & { openCdp: ReturnType<typeof vi.fn> };
}

describe("my_browser_list_tabs", () => {
  it("summarizes tabs with host and mount state", async () => {
    const result = await toolListTabs(fakeGateway());
    const payload = JSON.parse(text(result.content[0]));

    expect(result.isError).toBeUndefined();
    expect(payload.total).toBe(2);
    expect(payload.tabs[0]).toMatchObject({ tabId: 142, host: "app.example.com", mounted: false });
  });

  it("filters by text, by mount state and by limit", async () => {
    const gateway = fakeGateway({ listTabs: vi.fn(async () => [dashboard, { ...docs, attached: true }]) });

    const filtered = JSON.parse(text((await toolListTabs(gateway, { filter: "docs" })).content[0]));
    expect(filtered.tabs.map((t: { tabId: number }) => t.tabId)).toEqual([143]);

    const mounted = JSON.parse(text((await toolListTabs(gateway, { mountedOnly: true })).content[0]));
    expect(mounted.tabs.map((t: { tabId: number }) => t.tabId)).toEqual([143]);

    const limited = JSON.parse(text((await toolListTabs(gateway, { limit: 1 })).content[0]));
    expect(limited.tabs).toHaveLength(1);
    expect(limited.total).toBe(2);
  });

  it("reports an unreachable relay as a tool error", async () => {
    const gateway = fakeGateway({
      listTabs: vi.fn(async () => {
        throw new GatewayError("RELAY_UNREACHABLE", "relay down");
      }),
    });

    const result = await toolListTabs(gateway);
    expect(result.isError).toBe(true);
    expect(JSON.parse(text(result.content[0]))).toEqual({
      error: "RELAY_UNREACHABLE",
      message: "relay down",
    });
  });
});

describe("my_browser_resolve_tab", () => {
  it("resolves the active tab into a scoped handoff", async () => {
    const result = await toolResolveTab(fakeGateway(), { tab: "active" });
    const payload = JSON.parse(text(result.content[0]));

    expect(payload).toMatchObject({
      tabId: 142,
      host: "app.example.com",
      capToken: "cap_abc123",
      cdpUrl: "ws://127.0.0.1:19222/cdp/cap_abc123/tab/142",
      agentBrowserPrefix:
        "agent-browser --cdp ws://127.0.0.1:19222/cdp/cap_abc123/tab/142 --session pi-tab-142",
    });
  });

  it("picks the most recently active tab", async () => {
    const older = tab({ tabId: 1, active: true, lastActiveAt: 10 });
    const newer = tab({ tabId: 2, active: true, lastActiveAt: 99 });
    const gateway = fakeGateway({ listTabs: vi.fn(async () => [older, newer]) });

    const payload = JSON.parse(text((await toolResolveTab(gateway, { tab: "active" })).content[0]));
    expect(payload.tabId).toBe(2);
  });

  it("maps an authorization refusal onto the tool error", async () => {
    const gateway = fakeGateway({
      attachTab: vi.fn(async () => ({
        ok: false as const,
        errorCode: "TAB_NOT_ALLOWED",
        error: "Tab is not in the manual allowlist",
      })),
    });

    const result = await toolResolveTab(gateway, { tab: 142 });
    expect(result.isError).toBe(true);
    expect(JSON.parse(text(result.content[0]))).toMatchObject({
      error: "TAB_NOT_ALLOWED",
    });
  });

  it("rejects an unknown tab without attaching anything", async () => {
    const gateway = fakeGateway();
    const result = await toolResolveTab(gateway, { tab: 999 });

    expect(result.isError).toBe(true);
    expect(JSON.parse(text(result.content[0])).error).toBe("TAB_NOT_FOUND");
    expect(gateway.attachTab).not.toHaveBeenCalled();
  });
});

describe("my_browser_read_tab_text", () => {
  it("reads the page text through the scoped CDP endpoint and closes the socket", async () => {
    const { session, send, close } = fakeSession(() => ({
      result: { value: { title: "App Dashboard", url: "https://app.example.com/dashboard", text: "hello" } },
    }));
    const gateway = fakeGateway({ openCdp: vi.fn(async () => session) });

    const result = await toolReadTabText(gateway, { tab: 142 });
    const payload = JSON.parse(text(result.content[0]));

    expect(payload).toMatchObject({ tabId: 142, title: "App Dashboard", text: "hello", truncated: false });
    expect(send).toHaveBeenCalledWith("Runtime.evaluate", expect.objectContaining({ returnByValue: true }));
    expect(close).toHaveBeenCalled();
  });

  it("truncates long text and marks it", async () => {
    const { session } = fakeSession(() => ({
      result: { value: { title: "T", url: "https://x.test/", text: "a".repeat(50) } },
    }));
    const gateway = fakeGateway({ openCdp: vi.fn(async () => session) });

    const payload = JSON.parse(text((await toolReadTabText(gateway, { tab: 142, maxChars: 10 })).content[0]));
    expect(payload.text).toBe("a".repeat(10));
    expect(payload.truncated).toBe(true);
  });

  it("returns Markdown with the title and url when asked", async () => {
    const { session } = fakeSession(() => ({
      result: { value: { title: "Docs", url: "https://docs.example.com/guide", text: "body" } },
    }));
    const gateway = fakeGateway({ openCdp: vi.fn(async () => session) });

    const payload = JSON.parse(
      text((await toolReadTabText(gateway, { tab: 143, format: "markdown" })).content[0]),
    );
    expect(payload.markdown).toBe("# Docs\n\nhttps://docs.example.com/guide\n\nbody");
  });

  it("reports a missing selector and a revoked grant as tool errors", async () => {
    const empty = fakeGateway({
      openCdp: vi.fn(async () => fakeSession(() => ({ result: { value: null } })).session),
    });
    const missing = await toolReadTabText(empty, { tab: 142, selector: "#nope" });
    expect(missing.isError).toBe(true);
    expect(JSON.parse(text(missing.content[0])).error).toBe("SELECTOR_NOT_FOUND");

    const revoked = fakeGateway({
      openCdp: vi.fn(async () => {
        throw new CdpError("UNAUTHORIZED", "Authorization revoked: TAB_RESTRICTED");
      }),
    });
    const denied = await toolReadTabText(revoked, { tab: 142 });
    expect(denied.isError).toBe(true);
    expect(JSON.parse(text(denied.content[0]))).toMatchObject({
      error: "UNAUTHORIZED",
      message: "Authorization revoked: TAB_RESTRICTED",
    });
  });
});

describe("my_browser_screenshot", () => {
  it("returns a small PNG untouched", async () => {
    const { session, send } = fakeSession(() => ({ data: "cG5n" }));
    const gateway = fakeGateway({ openCdp: vi.fn(async () => session) });

    const result = await toolScreenshot(gateway, { tab: 142 });

    expect(result.content[0]).toMatchObject({ type: "image", mimeType: "image/png", data: "cG5n" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("recaptures an oversized PNG as JPEG", async () => {
    const big = "A".repeat(3_000_000);
    const { session, send } = fakeSession((method, params) =>
      params?.format === "jpeg" ? { data: "anBlZw==" } : { data: big },
    );
    const gateway = fakeGateway({ openCdp: vi.fn(async () => session) });

    const result = await toolScreenshot(gateway, { tab: 142, fullPage: true });
    const meta = JSON.parse(text(result.content[1]));

    expect(result.content[0]).toMatchObject({ type: "image", mimeType: "image/jpeg", data: "anBlZw==" });
    expect(meta.downgradedToJpeg).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(
      "Page.captureScreenshot",
      expect.objectContaining({ format: "jpeg", quality: 70, captureBeyondViewport: true }),
    );
  });
});

describe("my_browser_relay_status", () => {
  it("passes the relay view through", async () => {
    const payload = JSON.parse(text((await toolRelayStatus(fakeGateway())).content[0]));
    expect(payload).toMatchObject({ running: true, port: 19222, extensionConnected: true, tabCount: 2 });
  });

  it("reports a gateway failure as a tool error", async () => {
    const gateway = fakeGateway({
      relayStatus: vi.fn(async () => {
        throw new GatewayError("RELAY_UNREACHABLE", "down");
      }),
    });
    const result = await toolRelayStatus(gateway);
    expect(result.isError).toBe(true);
  });
});
