import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PROTOCOL_VERSION, type TabInfo } from "@pi-browser-tabs/protocol";
import { writeRelayConfig } from "@pi-browser-tabs/relay-server";
import { RelayClient } from "./relay-client.js";

// Spawning a real relay daemon from a unit test would bind a real port; the seam under test
// is the epoch guard, not process supervision.
vi.mock("node:child_process", () => ({
  spawn: vi.fn(() => ({ unref: () => {} })),
}));

async function waitFor(predicate: () => boolean, message: string, ms = 2_000): Promise<void> {
  const startedAt = Date.now();
  while (!predicate()) {
    if (Date.now() - startedAt > ms) throw new Error(`Timed out waiting for ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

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

  it("never lets a superseded enable shut down the relay a newer enable just started", async () => {
    const relayClient = createClient();
    const fetchSpy = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.endsWith("/api/tabs")) {
        return jsonResponse({ tabs: [], status: { authMode: "on-demand" } });
      }
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal("fetch", fetchSpy);
    vi.spyOn(relayClient, "connectEventStream").mockImplementation(() => {});

    let releaseStaleProbe: (() => void) | null = null;
    let probeCalls = 0;
    vi.spyOn(relayClient, "checkHealth").mockImplementation(async () => {
      probeCalls += 1;
      // 1st probe: the first enable sees a relay from an older protocol version and decides
      // to hot-upgrade it. 2nd probe: the re-check inside shutdownRunningRelay, which is
      // exactly the window where /browser off + on used to let the stale flow kill the new relay.
      if (probeCalls <= 2) {
        if (probeCalls === 2) {
          await new Promise<void>((resolve) => {
            releaseStaleProbe = resolve;
          });
        }
        return { ok: true, version: "0.1.0-stale", pid: 4242 };
      }
      return { ok: true, version: PROTOCOL_VERSION };
    });

    const stale = relayClient.ensureRelayRunning({ autoUpgrade: true });
    await waitFor(() => releaseStaleProbe !== null, "the stale flow to reach its shutdown probe");

    // /browser off then /browser on: the newest epoch owns the client from here on.
    relayClient.dispose();
    await expect(relayClient.start()).resolves.toBe(true);

    releaseStaleProbe!();
    await expect(stale).resolves.toBe(false);

    const shutdownPosts = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => url.endsWith("/api/shutdown"));
    expect(shutdownPosts).toEqual([]);
  });

  it("does not spawn a relay from a flow a newer enable superseded", async () => {
    const relayClient = createClient();
    let releaseProbe: (() => void) | null = null;
    vi.spyOn(relayClient, "checkHealth").mockImplementation(async () => {
      if (!releaseProbe) {
        await new Promise<void>((resolve) => {
          releaseProbe = resolve;
        });
      }
      return { ok: false };
    });
    vi.mocked(spawn).mockClear();

    const stale = relayClient.ensureRelayRunning({ autoUpgrade: false });
    await waitFor(() => releaseProbe !== null, "the stale flow to start probing");

    relayClient.dispose();
    releaseProbe!();

    await expect(stale).resolves.toBe(false);
    expect(vi.mocked(spawn)).not.toHaveBeenCalled();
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
