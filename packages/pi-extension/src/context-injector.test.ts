import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { ExtToRelayMessage, RelayToExtMessage, TabInfo } from "@pi-browser-tabs/protocol";
import { createRelayServer, writeRelayConfig, type RelayServerInstance } from "@pi-browser-tabs/relay-server";
import { resolvePromptBrowserContext } from "./context-injector.js";
import { RelayClient } from "./relay-client.js";

describe("resolvePromptBrowserContext (integration with Relay)", () => {
  let relay: RelayServerInstance | null = null;
  let extWs: WebSocket | null = null;
  let relayClient: RelayClient | null = null;
  let tmpDir: string | null = null;

  afterEach(async () => {
    relayClient?.dispose();
    relayClient = null;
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
  });

  it("auto-attaches referenced tabs and injects ready-to-run agent-browser command prefixes", async () => {
    const token = "pi_ext_integration_token_123456";
    relay = await createRelayServer({
      host: "127.0.0.1",
      port: 0,
      token,
      allowTestOrigin: true,
      heartbeatIntervalMs: 60_000,
    });

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-browser-test-"));
    const cfgPath = path.join(tmpDir, "config.json");
    writeRelayConfig(
      { host: "127.0.0.1", port: relay.port, token, updatedAt: Date.now() },
      cfgPath,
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
      version: "0.1.0",
      authMode: "on-demand",
      blockedDomains: [],
      idleDetachMinutes: 10,
    });
    sendExt({ type: "tabs.sync", tabs });
    await new Promise((r) => setTimeout(r, 30));

    relayClient = new RelayClient({ configPath: cfgPath });
    const referencedIds: number[] = [];
    const res = await resolvePromptBrowserContext(
      "帮我检查 $tab:142(localhost:3000) 页面上的错误，顺便对比 $tab:999(missing)",
      relayClient,
      {
        agentBrowserInstalled: true,
        onTabReferenced: (id) => referencedIds.push(id),
      },
    );

    expect(res.hasMentions).toBe(true);
    expect(attached.has(142)).toBe(true);
    expect(referencedIds).toEqual([142]);
    expect(res.resolved).toHaveLength(2);
    expect(res.resolved[0]?.attached).toBe(true);
    // Must use short-lived per-tab `cap_` capability token and NEVER leak the master relay token!
    expect(res.resolved[0]?.commandPrefix).toMatch(
      new RegExp(`^agent-browser --cdp ws://127\\.0\\.0\\.1:${relay.port}/cdp/cap_[A-Za-z0-9_-]+/tab/142 --session pi-tab-142$`),
    );
    expect(res.contextText).not.toContain(token);
    expect(res.resolved[1]?.attached).toBe(false);
    expect(res.warnings).toHaveLength(1);
    expect(res.contextText).toContain("<browser_tabs_context>");
    expect(res.contextText).toContain("Tab #142 [attached, active]");
    expect(res.contextText).toContain("read` tool");
    expect(res.contextText).toContain("[UNAVAILABLE]");
  });
});
