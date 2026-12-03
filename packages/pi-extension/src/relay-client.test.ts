import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TabInfo } from "@pi-browser-tabs/protocol";
import { writeRelayConfig } from "@pi-browser-tabs/relay-server";
import { RelayClient } from "./relay-client.js";

const attachedTab: TabInfo = {
  tabId: 142,
  windowId: 1,
  index: 0,
  title: "App Dashboard",
  url: "http://localhost:3000/dashboard",
  active: true,
  pinned: false,
  incognito: false,
  attached: true,
  allowed: false,
  restricted: false,
};

describe("RelayClient.attachTab capability enforcement", () => {
  let tmpDir: string | null = null;
  let client: RelayClient | null = null;

  afterEach(() => {
    client?.dispose();
    client = null;
    vi.unstubAllGlobals();
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  function createClient(): RelayClient {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-relay-client-"));
    const configPath = path.join(tmpDir, "config.json");
    writeRelayConfig(
      {
        host: "127.0.0.1",
        port: 19222,
        token: "pi_client_test_token_123456",
        updatedAt: Date.now(),
      },
      configPath,
    );
    client = new RelayClient({ configPath });
    return client;
  }

  function stubAttachResponse(body: unknown): void {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
  }

  it("returns UNAUTHORIZED instead of falling back to the master relay token", async () => {
    const relayClient = createClient();
    stubAttachResponse({
      ok: true,
      tab: attachedTab,
      cdpUrl: "ws://127.0.0.1:19222/cdp/tab/142",
    });

    const res = await relayClient.attachTab(142);

    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected attach to fail without a capability token");
    expect(res.errorCode).toBe("UNAUTHORIZED");
    expect(res.error).toMatch(/capability token/);
  });

  it("lets only the newest start drive the event stream", async () => {
    const relayClient = createClient();
    const gates: Array<(ok: boolean) => void> = [];
    vi.spyOn(relayClient, "ensureRelayRunning").mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          gates.push(resolve);
        }),
    );
    const connectSpy = vi.spyOn(relayClient, "connectEventStream").mockImplementation(() => {});

    const staleStart = relayClient.start();
    relayClient.dispose();
    const currentStart = relayClient.start();

    gates[1]!(false);
    await expect(currentStart).resolves.toBe(false);
    expect(connectSpy).toHaveBeenCalledTimes(1);

    gates[0]!(true);
    await expect(staleStart).resolves.toBe(false);
    expect(connectSpy).toHaveBeenCalledTimes(1);
  });

  it("accepts a per-tab capability token response", async () => {
    const relayClient = createClient();
    stubAttachResponse({
      ok: true,
      tab: attachedTab,
      cdpToken: "cap_abc123",
      cdpTokenExpiresAt: 1_700_000_000_000,
      cdpUrl: "ws://127.0.0.1:19222/cdp/cap_abc123/tab/142",
    });

    const res = await relayClient.attachTab(142);

    expect(res).toEqual({
      ok: true,
      tab: attachedTab,
      cdpToken: "cap_abc123",
      cdpTokenExpiresAt: 1_700_000_000_000,
      cdpUrl: "ws://127.0.0.1:19222/cdp/cap_abc123/tab/142",
    });
  });
});
