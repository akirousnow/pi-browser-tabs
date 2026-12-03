import { describe, expect, it } from "vitest";
import {
  buildAgentBrowserPrefix,
  buildScopedCdpUrl,
  buildSessionName,
  extractDollarCompletionToken,
  extractTabIdsFromCommand,
  formatTabSlug,
  formatTabToken,
  isUrlRestricted,
  parseTabMentions,
} from "./token-parser.js";

describe("formatTabSlug & formatTabToken", () => {
  it("strips www and preserves port", () => {
    expect(formatTabSlug("https://www.github.com/org/repo")).toBe("github.com");
    expect(formatTabSlug("http://localhost:3000/dashboard")).toBe("localhost:3000");
  });

  it("formats canonical $tab token", () => {
    expect(
      formatTabToken({ tabId: 142, url: "https://github.com/vercel-labs/agent-browser", title: "Repo" }),
    ).toBe("$tab:142(github.com)");
  });

  it("falls back to title slug when URL is non-http", () => {
    expect(formatTabSlug("", "My Local Page")).toBe("my-local-page");
  });
});

describe("parseTabMentions", () => {
  it("parses single and multiple tab mentions in English and Chinese prose", () => {
    const prompt = "帮我对比$tab:142(localhost:3000)和 $tab:156(github.com) 的内容，再看看 $tab:active";
    const mentions = parseTabMentions(prompt);
    expect(mentions).toHaveLength(3);
    expect(mentions[0]).toMatchObject({ kind: "id", tabId: 142, label: "localhost:3000" });
    expect(mentions[1]).toMatchObject({ kind: "id", tabId: 156, label: "github.com" });
    expect(mentions[2]).toMatchObject({ kind: "active" });
  });

  it("ignores escaped or mid-identifier occurrences and normal shell vars", () => {
    const prompt = "echo $HOME $PATH $100 \\$tab:12 foo$tab:34 $tab:99";
    const mentions = parseTabMentions(prompt);
    expect(mentions).toHaveLength(1);
    expect(mentions[0]).toMatchObject({ kind: "id", tabId: 99 });
  });
});

describe("extractDollarCompletionToken", () => {
  it("triggers after whitespace, start of line, and Chinese punctuation", () => {
    expect(extractDollarCompletionToken("$")).toEqual({ prefix: "$", query: "" });
    expect(extractDollarCompletionToken("check $git")).toEqual({ prefix: "$git", query: "git" });
    expect(extractDollarCompletionToken("打开，$3000")).toEqual({ prefix: "$3000", query: "3000" });
    expect(extractDollarCompletionToken("查看$git", { allowAfterCjk: true })).toEqual({
      prefix: "$git",
      query: "git",
    });
  });

  it("avoids triggering on shell env vars or already-completed tokens", () => {
    expect(extractDollarCompletionToken("echo $HOME")).toBeNull();
    expect(extractDollarCompletionToken("echo ${PATH}")).toBeNull();
    expect(extractDollarCompletionToken("inspect $tab:142(github.com)")).toBeNull();
    expect(extractDollarCompletionToken("foo$bar")).toBeNull();
  });
});

describe("isUrlRestricted", () => {
  it("blocks internal browser schemes and Chrome Web Store", () => {
    expect(isUrlRestricted("chrome://extensions").restricted).toBe(true);
    expect(isUrlRestricted("chrome-extension://abc/popup.html").restricted).toBe(true);
    expect(isUrlRestricted("https://chromewebstore.google.com/detail/xyz").restricted).toBe(true);
  });

  it("enforces user domain blocklist with subdomain matching", () => {
    expect(isUrlRestricted("https://my.bank.example.com/login", ["bank.example.com"]).restricted).toBe(true);
    expect(isUrlRestricted("https://bank.example.com", ["*.bank.example.com"]).restricted).toBe(true);
    expect(isUrlRestricted("https://github.com", ["bank.example.com"]).restricted).toBe(false);
  });
});

describe("command helpers", () => {
  it("builds shell-safe scoped CDP URL and extracts tab IDs", () => {
    const url = buildScopedCdpUrl("127.0.0.1", 19222, "abc_123-XYZ", 42);
    expect(url).toBe("ws://127.0.0.1:19222/cdp/abc_123-XYZ/tab/42");
    const prefix = buildAgentBrowserPrefix("127.0.0.1", 19222, "abc_123-XYZ", 42);
    expect(prefix).toBe("agent-browser --cdp ws://127.0.0.1:19222/cdp/abc_123-XYZ/tab/42 --session pi-tab-42");
    expect(extractTabIdsFromCommand(`${prefix} snapshot -i`)).toEqual([42]);
  });

  it("scopes the agent-browser session name per Pi session when a session key is given", () => {
    expect(buildSessionName(42)).toBe("pi-tab-42");
    expect(buildSessionName(42, "ab12cd34")).toBe("pi-tab-ab12cd34-42");

    const prefix = buildAgentBrowserPrefix("127.0.0.1", 19222, "abc_123-XYZ", 42, "ab12cd34");
    expect(prefix).toBe(
      "agent-browser --cdp ws://127.0.0.1:19222/cdp/abc_123-XYZ/tab/42 --session pi-tab-ab12cd34-42",
    );
    expect(extractTabIdsFromCommand(`${prefix} snapshot -i`)).toEqual([42]);
  });
});
