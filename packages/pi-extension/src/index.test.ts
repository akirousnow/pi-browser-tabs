import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";
import type {
  AutocompleteProviderFactory,
  BeforeAgentStartEvent,
  BeforeAgentStartEventResult,
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
  SessionShutdownEvent,
  SessionStartEvent,
  ToolCallEvent,
} from "@earendil-works/pi-coding-agent";
import type { AutocompleteProvider } from "@earendil-works/pi-tui";
import {
  PROTOCOL_VERSION,
  type ExtToRelayMessage,
  type RelayToExtMessage,
  type TabInfo,
} from "@pi-browser-tabs/protocol";
import {
  createRelayServer,
  writeRelayConfig,
  type RelayServerInstance,
} from "@pi-browser-tabs/relay-server";

vi.mock("@earendil-works/pi-tui", () => ({
  fuzzyFilter: <T>(items: T[], query: string, getText: (item: T) => string): T[] => {
    const needle = query.toLowerCase();
    return items.filter((item) => getText(item).toLowerCase().includes(needle));
  },
}));

import piBrowserTabsExtension from "./index.js";

function createMockPiHost() {
  const busListeners = new Map<string, Array<(data: unknown) => void>>();
  const sessionStartHandlers: Array<(event: SessionStartEvent, ctx: ExtensionContext) => Promise<void> | void> = [];
  const sessionShutdownHandlers: Array<(event: SessionShutdownEvent, ctx: ExtensionContext) => Promise<void> | void> = [];
  const beforeAgentStartHandlers: Array<
    (event: BeforeAgentStartEvent, ctx: ExtensionContext) => Promise<BeforeAgentStartEventResult | void> | BeforeAgentStartEventResult | void
  > = [];
  const toolCallHandlers: Array<(event: ToolCallEvent, ctx: ExtensionContext) => Promise<void> | void> = [];
  const commands = new Map<
    string,
    {
      handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
    }
  >();

  const emittedFooterSets: unknown[] = [];
  const emittedFooterRemovals: unknown[] = [];

  const events = {
    on(channel: string, handler: (data: unknown) => void) {
      const list = busListeners.get(channel) ?? [];
      list.push(handler);
      busListeners.set(channel, list);
      return () => {};
    },
    emit(channel: string, data: unknown) {
      if (channel === "open-tui:footer:set") emittedFooterSets.push(data);
      if (channel === "open-tui:footer:remove") emittedFooterRemovals.push(data);
      for (const fn of busListeners.get(channel) ?? []) {
        fn(data);
      }
    },
  };

  events.on("open-tui:footer:query", () => {
    events.emit("open-tui:footer:state", { available: true, lifecycle: "lc-ext-test" });
  });

  const notifications: Array<{ message: string; type?: string }> = [];
  const autocompleteFactories: AutocompleteProviderFactory[] = [];

  const ctx: ExtensionCommandContext = {
    hasUI: true,
    mode: "tui",
    cwd: process.cwd(),
    waitForIdle: async () => {},
    ui: {
      select: async () => undefined,
      confirm: async () => false,
      notify: (message, type) => {
        notifications.push({ message, type });
      },
      setStatus: vi.fn(),
      pasteToEditor: vi.fn(),
      addAutocompleteProvider: (factory) => {
        autocompleteFactories.push(factory);
      },
    },
  };

  const pi: ExtensionAPI = {
    events,
    on(event: string, handler: (...args: any[]) => any) {
      if (event === "session_start") sessionStartHandlers.push(handler);
      if (event === "session_shutdown") sessionShutdownHandlers.push(handler);
      if (event === "before_agent_start") beforeAgentStartHandlers.push(handler);
      if (event === "tool_call") toolCallHandlers.push(handler);
      return () => {};
    },
    registerCommand(name, options) {
      commands.set(name, { handler: options.handler });
    },
    exec: vi.fn(async () => ({ stdout: "agent-browser 1.0.0\n", stderr: "", code: 0 })),
  };

  return {
    pi,
    ctx,
    notifications,
    autocompleteFactories,
    emittedFooterSets,
    emittedFooterRemovals,
    async emitSessionStart() {
      for (const h of sessionStartHandlers) {
        await h({ type: "session_start", reason: "startup" }, ctx);
      }
    },
    async emitSessionShutdown() {
      for (const h of sessionShutdownHandlers) {
        await h({ type: "session_shutdown", reason: "exit" }, ctx);
      }
    },
    async emitBeforeAgentStart(prompt: string) {
      let lastResult: BeforeAgentStartEventResult | void = undefined;
      for (const h of beforeAgentStartHandlers) {
        lastResult = await h(
          { type: "before_agent_start", messageType: "user", prompt, systemPrompt: "" },
          ctx,
        );
      }
      return lastResult;
    },
    async emitToolCall(toolName: string, command: string) {
      for (const h of toolCallHandlers) {
        await h(
          { type: "tool_call", toolCallId: "tc-1", toolName, input: { command } },
          ctx,
        );
      }
    },
    async runBrowserCommand(args = "") {
      const cmd = commands.get("browser");
      if (!cmd) throw new Error("/browser command not registered");
      await cmd.handler(args, ctx);
    },
  };
}

const baseProvider: AutocompleteProvider = {
  triggerCharacters: ["@"],
  async getSuggestions() {
    return null;
  },
  applyCompletion(lines, cursorLine, cursorCol) {
    return { lines, cursorLine, cursorCol };
  },
};

describe("piBrowserTabsExtension opt-in activation via /browser", () => {
  let relay: RelayServerInstance | null = null;
  let extWs: WebSocket | null = null;
  let tmpDir: string | null = null;
  let host: ReturnType<typeof createMockPiHost> | null = null;
  const origRelayDir = process.env.PI_BROWSER_RELAY_DIR;

  afterEach(async () => {
    if (host) {
      await host.emitSessionShutdown();
      host = null;
    }
    extWs?.terminate();
    extWs = null;
    if (relay) {
      await relay.close();
      relay = null;
    }
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
    if (origRelayDir === undefined) {
      delete process.env.PI_BROWSER_RELAY_DIR;
    } else {
      process.env.PI_BROWSER_RELAY_DIR = origRelayDir;
    }
  });

  it("stays disabled on session_start until /browser is invoked, and disables cleanly via /browser off", async () => {
    const token = "opt_in_integration_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-browser-optin-"));
    process.env.PI_BROWSER_RELAY_DIR = tmpDir;
    writeRelayConfig(
      { host: "127.0.0.1", port: relay.port, token, updatedAt: Date.now() },
      path.join(tmpDir, "config.json"),
    );

    extWs = new WebSocket(`ws://127.0.0.1:${relay.port}/ext?token=${token}`);
    await new Promise<void>((resolve, reject) => {
      extWs!.once("open", () => resolve());
      extWs!.once("error", reject);
    });

    const sendExt = (m: ExtToRelayMessage) => extWs!.send(JSON.stringify(m));
    const attached = new Set<number>();

    extWs.on("message", (raw) => {
      const msg = JSON.parse(raw.toString("utf8")) as RelayToExtMessage;
      if (msg.type === "rpc.request" && msg.method === "debugger.attach") {
        const tabId = Number(msg.params?.tabId);
        attached.add(tabId);
        sendExt({
          type: "rpc.response",
          id: msg.id,
          ok: true,
          result: {
            tabId,
            targetInfo: {
              targetId: `tab-${tabId}`,
              type: "page",
              title: "App Dashboard",
              url: "http://localhost:3000/dashboard",
              attached: true,
              canAccessOpener: false,
            },
          },
        });
      }
    });

    const tabs: TabInfo[] = [
      {
        tabId: 142,
        windowId: 1,
        index: 0,
        title: "App Dashboard",
        url: "http://localhost:3000/dashboard",
        active: true,
        pinned: false,
        incognito: false,
        attached: false,
        allowed: false,
        restricted: false,
      },
    ];

    sendExt({
      type: "hello",
      extensionId: "mock-ext",
      version: PROTOCOL_VERSION,
      authMode: "on-demand",
      blockedDomains: [],
      idleDetachMinutes: 10,
    });
    sendExt({ type: "tabs.sync", tabs });
    await new Promise((r) => setTimeout(r, 30));

    host = createMockPiHost();
    piBrowserTabsExtension(host.pi);
    await host.emitSessionStart();

    // 1. Default state: disabled — zero UI rendered, autocomplete silent, prompt & tool hooks inactive.
    expect(host.emittedFooterSets).toHaveLength(0);
    expect(host.ctx.ui.setStatus).not.toHaveBeenCalled();

    const provider = host.autocompleteFactories[0]!(baseProvider);
    const signal = new AbortController().signal;
    expect(await provider.getSuggestions(["查看 $"], 0, 4, { signal })).toBeNull();

    const beforeDisabled = await host.emitBeforeAgentStart("检查 $tab:142(localhost:3000)");
    expect(beforeDisabled).toBeUndefined();
    expect(attached.size).toBe(0);

    await host.emitToolCall(
      "bash",
      `agent-browser --cdp ws://127.0.0.1:${relay.port}/cdp/cap_x/tab/142 snapshot`,
    );
    expect(attached.size).toBe(0);

    // `/browser status` while disabled reports disabled without auto-enabling.
    await host.runBrowserCommand("status");
    expect(host.notifications.at(-1)?.message).toContain("未开启");
    expect(host.emittedFooterSets).toHaveLength(0);

    // 2. Typing bare `/browser` activates the extension!
    await host.runBrowserCommand("");
    expect(host.notifications.at(-1)?.message).toContain("Browser Tabs 已开启");
    expect(host.emittedFooterSets.length).toBeGreaterThan(0);

    const activeSuggestions = await provider.getSuggestions(["查看 $"], 0, 4, { signal });
    expect(activeSuggestions).not.toBeNull();
    expect(activeSuggestions!.items.map((i) => i.value)).toEqual([
      "$tab:active",
      "$tab:142(localhost:3000)",
    ]);

    const beforeEnabled = await host.emitBeforeAgentStart("检查 $tab:142(localhost:3000)");
    expect(beforeEnabled?.message?.content).toContain("<browser_tabs_context>");
    expect(beforeEnabled?.message?.content).toContain("Tab #142 [attached, active]");
    expect(attached.has(142)).toBe(true);

    // 3. `/browser off` disables cleanly and removes the UI indicator.
    await host.runBrowserCommand("off");
    expect(host.notifications.at(-1)?.message).toContain("已关闭");
    expect(host.emittedFooterRemovals.length).toBeGreaterThan(0);
    expect(await provider.getSuggestions(["查看 $"], 0, 4, { signal })).toBeNull();
    expect(await host.emitBeforeAgentStart("再次检查 $tab:142(localhost:3000)")).toBeUndefined();

    await host.runBrowserCommand("status");
    expect(host.notifications.at(-1)?.message).toContain("未开启");
  });
});
