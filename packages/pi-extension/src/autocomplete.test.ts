import { describe, expect, it } from "vitest";
import type { AutocompleteProvider } from "@earendil-works/pi-tui";
import type { TabInfo } from "@pi-browser-tabs/protocol";
import { createBrowserTabAutocompleteProvider } from "./autocomplete.js";

const mockTabs: TabInfo[] = [
  {
    tabId: 142,
    windowId: 1,
    index: 0,
    title: "Dashboard - Localhost",
    url: "http://localhost:3000/dashboard",
    active: true,
    pinned: false,
    incognito: false,
    attached: false,
    allowed: false,
    restricted: false,
  },
  {
    tabId: 156,
    windowId: 1,
    index: 1,
    title: "vercel-labs/agent-browser",
    url: "https://github.com/vercel-labs/agent-browser",
    active: false,
    pinned: false,
    incognito: false,
    attached: true,
    allowed: true,
    restricted: false,
  },
  {
    tabId: 999,
    windowId: 1,
    index: 2,
    title: "Extensions",
    url: "chrome://extensions",
    active: false,
    pinned: false,
    incognito: false,
    attached: false,
    allowed: true,
    restricted: true,
    restrictedReason: "Browser internal scheme",
  },
];

const baseProvider: AutocompleteProvider = {
  triggerCharacters: ["@", "#"],
  async getSuggestions() {
    return null;
  },
  applyCompletion(lines, cursorLine, cursorCol) {
    return { lines, cursorLine, cursorCol };
  },
};

describe("createBrowserTabAutocompleteProvider", () => {
  it("merges $ into triggerCharacters and suggests active alias + eligible tabs", async () => {
    const provider = createBrowserTabAutocompleteProvider(baseProvider, {
      getTabs: () => mockTabs,
      getActiveTab: () => mockTabs[0],
      getAuthMode: () => "on-demand",
    });

    expect(provider.triggerCharacters).toEqual(["@", "#", "$"]);

    const signal = new AbortController().signal;
    const res = await provider.getSuggestions(["查看 $"], 0, 4, { signal });
    expect(res).not.toBeNull();
    expect(res!.prefix).toBe("$");
    // Should include $tab:active + 2 eligible tabs (restricted tab 999 excluded)
    expect(res!.items.map((i) => i.value)).toEqual([
      "$tab:active",
      "$tab:156(github.com)",
      "$tab:142(localhost:3000)",
    ]);
  });

  it("filters by query, stays silent on $HOME, and respects manual-allowlist mode", async () => {
    const provider = createBrowserTabAutocompleteProvider(baseProvider, {
      getTabs: () => mockTabs,
      getActiveTab: () => mockTabs[0],
      getAuthMode: () => "manual-allowlist",
    });
    const signal = new AbortController().signal;

    // Only tab 156 has allowed=true
    const res = await provider.getSuggestions(["$"], 0, 1, { signal });
    expect(res!.items.map((i) => i.value)).toEqual(["$tab:156(github.com)"]);

    // Shell env var must not trigger tab suggestions
    const envRes = await provider.getSuggestions(["echo $HOME"], 0, 10, { signal });
    expect(envRes).toBeNull();
  });

  it("applies completion cleanly with trailing space and accurate cursor offset", () => {
    const provider = createBrowserTabAutocompleteProvider(baseProvider, {
      getTabs: () => mockTabs,
      getActiveTab: () => mockTabs[0],
      getAuthMode: () => "on-demand",
    });

    const applied = provider.applyCompletion(
      ["帮我看看 $git 页面"],
      0,
      9,
      { value: "$tab:156(github.com)", label: "$tab:156(github.com)" },
      "$git",
    );
    expect(applied.lines[0]).toBe("帮我看看 $tab:156(github.com) 页面");
    // Trailing space already exists before "页面", so no double space inserted
    expect(applied.cursorCol).toBe(5 + "$tab:156(github.com)".length);

    const endApplied = provider.applyCompletion(
      ["inspect $142"],
      0,
      12,
      { value: "$tab:142(localhost:3000)", label: "$tab:142(localhost:3000)" },
      "$142",
    );
    expect(endApplied.lines[0]).toBe("inspect $tab:142(localhost:3000) ");
    expect(endApplied.cursorCol).toBe(endApplied.lines[0]!.length);
  });

  it("ranks recently used (MRU) tabs above other tabs", async () => {
    const provider = createBrowserTabAutocompleteProvider(baseProvider, {
      getTabs: () => mockTabs,
      getActiveTab: () => mockTabs[0],
      getAuthMode: () => "on-demand",
      getLastUsedAt: (tabId) => (tabId === 142 ? 999_999 : 0),
    });

    const res = await provider.getSuggestions(["$"], 0, 1, {
      signal: new AbortController().signal,
    });
    expect(res!.items.map((i) => i.value)).toEqual([
      "$tab:active",
      "$tab:142(localhost:3000)",
      "$tab:156(github.com)",
    ]);
  });

  it("stays silent while disabled and activates once enabled", async () => {
    let enabled = false;
    const provider = createBrowserTabAutocompleteProvider(baseProvider, {
      isEnabled: () => enabled,
      getTabs: () => mockTabs,
      getActiveTab: () => mockTabs[0],
      getAuthMode: () => "on-demand",
    });

    const signal = new AbortController().signal;
    const disabledRes = await provider.getSuggestions(["查看 $"], 0, 4, { signal });
    expect(disabledRes).toBeNull();

    enabled = true;
    const enabledRes = await provider.getSuggestions(["查看 $"], 0, 4, { signal });
    expect(enabledRes).not.toBeNull();
    expect(enabledRes!.items.map((i) => i.value)).toEqual([
      "$tab:active",
      "$tab:156(github.com)",
      "$tab:142(localhost:3000)",
    ]);
  });
});
