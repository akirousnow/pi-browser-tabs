import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { createBrowserStatusController } from "./status-ui.js";

function createMockEventBus() {
  const listeners = new Map<string, Array<(data: unknown) => void>>();
  return {
    on(channel: string, handler: (data: unknown) => void) {
      const list = listeners.get(channel) ?? [];
      list.push(handler);
      listeners.set(channel, list);
      return () => {};
    },
    emit(channel: string, data: unknown) {
      for (const fn of listeners.get(channel) ?? []) {
        fn(data);
      }
    },
  };
}

describe("createBrowserStatusController", () => {
  let tmpDir: string | null = null;

  afterEach(() => {
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it("publishes inline border segment via pi-open-tui protocol and clears setStatus fallback", () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-browser-ui-"));
    const uiConfigPath = path.join(tmpDir, "ui.json");
    const events = createMockEventBus();
    const emittedSets: any[] = [];
    const emittedRemovals: any[] = [];

    events.on("open-tui:footer:query", () => {
      events.emit("open-tui:footer:state", { available: true, lifecycle: "lc-1" });
    });
    events.on("open-tui:footer:set", (payload) => emittedSets.push(payload));
    events.on("open-tui:footer:remove", (payload) => emittedRemovals.push(payload));

    const setStatus = vi.fn();
    const pi = { events } as unknown as ExtensionAPI;
    const ctx = {
      hasUI: true,
      mode: "tui",
      ui: { setStatus },
    } as unknown as ExtensionContext;

    const ctrl = createBrowserStatusController(pi, uiConfigPath);
    ctrl.bindSession(ctx);
    ctrl.update(
      {
        version: "0.1.0",
        host: "127.0.0.1",
        port: 19222,
        pid: 1,
        extensionConnected: true,
        authMode: "on-demand",
        tabCount: 8,
        attachedTabIds: [42],
        blockedDomains: [],
        idleDetachMinutes: 10,
      },
      true,
    );

    expect(ctrl.isUsingOpenTui()).toBe(true);
    expect(emittedSets.at(-1)).toMatchObject({
      lifecycle: "lc-1",
      key: "pi-browser-tabs:status",
      position: { after: "model" },
    });
    // Fallback status bar must be cleared (undefined) so no extra line is rendered
    expect(setStatus).toHaveBeenLastCalledWith("browser-tabs", undefined);

    // Switching position moves the inline segment
    ctrl.setPosition("top-left");
    expect(emittedSets.at(-1)).toMatchObject({
      position: { row: 1, side: "left", edge: "end" },
    });

    // Hiding removes the segment cleanly
    ctrl.setPosition("hidden");
    expect(emittedRemovals.at(-1)).toEqual({ key: "pi-browser-tabs:status", lifecycle: "lc-1" });

    ctrl.dispose();
  });

  it("stays silent when initialized disabled and toggles rendering via setEnabled", () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-browser-ui-"));
    const uiConfigPath = path.join(tmpDir, "ui.json");
    const events = createMockEventBus();
    const emittedSets: unknown[] = [];
    const emittedRemovals: unknown[] = [];

    events.on("open-tui:footer:query", () => {
      events.emit("open-tui:footer:state", { available: true, lifecycle: "lc-2" });
    });
    events.on("open-tui:footer:set", (payload) => emittedSets.push(payload));
    events.on("open-tui:footer:remove", (payload) => emittedRemovals.push(payload));

    const setStatus = vi.fn();
    const pi = { events } as unknown as ExtensionAPI;
    const ctx = {
      hasUI: true,
      mode: "tui",
      ui: { setStatus },
    } as unknown as ExtensionContext;

    const ctrl = createBrowserStatusController(pi, uiConfigPath, { enabled: false });
    ctrl.bindSession(ctx);
    ctrl.update(null, false);

    expect(ctrl.isEnabled()).toBe(false);
    expect(emittedSets).toHaveLength(0);
    expect(emittedRemovals).toHaveLength(0);
    expect(setStatus).not.toHaveBeenCalled();

    // Enabling publishes immediately using discovered pi-open-tui lifecycle
    ctrl.setEnabled(true);
    expect(ctrl.isEnabled()).toBe(true);
    expect(emittedSets).toHaveLength(1);

    // Disabling removes the rendered segment cleanly
    ctrl.setEnabled(false);
    expect(ctrl.isEnabled()).toBe(false);
    expect(emittedRemovals.at(-1)).toEqual({ key: "pi-browser-tabs:status", lifecycle: "lc-2" });

    ctrl.dispose();
  });
});
