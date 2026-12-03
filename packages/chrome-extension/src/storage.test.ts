import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./storage.js";

describe("chrome-extension storage", () => {
  it("normalizes and persists settings safely", async () => {
    const store: Record<string, unknown> = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
        },
        session: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {}),
        },
      },
    };

    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);

    await saveSettings({
      ...DEFAULT_SETTINGS,
      port: 19999,
      token: "  tok_abc  ",
      authMode: "manual-allowlist",
      blockedDomains: [" bank.example.com ", ""],
      idleDetachMinutes: 5,
    });

    const loaded = await loadSettings();
    expect(loaded).toMatchObject({
      port: 19999,
      token: "tok_abc",
      authMode: "manual-allowlist",
      blockedDomains: ["bank.example.com"],
      idleDetachMinutes: 5,
    });
  });

  it("normalizes the shared authorization policy and drops unknown persisted keys", async () => {
    const store: Record<string, unknown> = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
        },
        session: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {}),
        },
      },
    };

    await saveSettings({
      ...DEFAULT_SETTINGS,
      authMode: "yolo",
      blockedDomains: ["  ", " bank.example.com "],
      idleDetachMinutes: -1,
      legacyField: "ignored",
    } as any);

    const loaded = await loadSettings();
    expect(loaded).toEqual({ ...DEFAULT_SETTINGS, blockedDomains: ["bank.example.com"] });
    expect(loaded).not.toHaveProperty("legacyField");
  });
});
