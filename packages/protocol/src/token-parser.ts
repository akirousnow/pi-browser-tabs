import type { DollarCompletionMatch, TabInfo, TabMention } from "./types.js";

export const ACTIVE_TAB_TOKEN = "$tab:active";

const RESTRICTED_SCHEMES = [
  "chrome:",
  "chrome-extension:",
  "devtools:",
  "edge:",
  "brave:",
  "vivaldi:",
  "opera:",
  "about:",
  "view-source:",
  "chrome-search:",
  "chrome-untrusted:",
];

const BUILTIN_RESTRICTED_HOSTS = new Set([
  "chromewebstore.google.com",
]);

/**
 * Check whether a tab URL cannot or should not be attached by chrome.debugger.
 */
export function isUrlRestricted(
  url: string | undefined,
  blockedDomains: readonly string[] = [],
): { restricted: boolean; reason?: string } {
  if (!url || !url.trim()) {
    return { restricted: true, reason: "Empty or unloaded URL" };
  }

  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();

  for (const scheme of RESTRICTED_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return { restricted: true, reason: `Browser internal scheme (${scheme})` };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { restricted: true, reason: "Invalid URL" };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BUILTIN_RESTRICTED_HOSTS.has(hostname)) {
    return { restricted: true, reason: "Chrome Web Store is restricted by browser policy" };
  }
  if (hostname === "chrome.google.com" && parsed.pathname.startsWith("/webstore")) {
    return { restricted: true, reason: "Chrome Web Store is restricted by browser policy" };
  }

  for (const rawRule of blockedDomains) {
    const domain = rawRule.trim().toLowerCase().replace(/^\*\./, "").replace(/^\./, "");
    if (!domain) continue;
    if (hostname === domain || hostname.endsWith(`.${domain}`)) {
      return { restricted: true, reason: `Blocked by domain rule: ${domain}` };
    }
  }

  return { restricted: false };
}

/**
 * Produce a short, URL-safe, space-free readable slug for `$tab:<id>(<slug>)`.
 */
export function formatTabSlug(url: string, title?: string): string {
  const maxLen = 28;

  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        let host = parsed.host.toLowerCase();
        if (host.startsWith("www.")) {
          host = host.slice(4);
        }
        const sanitizedHost = host.replace(/[^a-zA-Z0-9._:-]/g, "");
        if (sanitizedHost) {
          return sanitizedHost.slice(0, maxLen);
        }
      } else if (parsed.protocol === "file:") {
        const parts = parsed.pathname.split("/").filter(Boolean);
        const last = parts[parts.length - 1] ?? "file";
        const sanitized = decodeURIComponent(last).replace(/[^a-zA-Z0-9._-]/g, "-");
        if (sanitized) {
          return sanitized.slice(0, maxLen);
        }
      }
    } catch {
      // Fallback to title
    }
  }

  if (title) {
    const sanitized = title
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9._-]/g, "");
    if (sanitized) {
      return sanitized.slice(0, maxLen);
    }
  }

  return "tab";
}

/**
 * Format a canonical Pi prompt tab mention token: `$tab:<tabId>(<host>)`.
 */
export function formatTabToken(tab: Pick<TabInfo, "tabId" | "url" | "title">): string {
  const slug = formatTabSlug(tab.url, tab.title);
  return `$tab:${tab.tabId}(${slug})`;
}

/**
 * Parse all `$tab:<id>(...)` and `$tab:active` mentions from a prompt string.
 * Supports whitespace-separated English as well as adjacent CJK characters without spaces.
 * Skips escaped `\$tab:...` and mid-identifier occurrences like `foo$tab:1`.
 */
export function parseTabMentions(text: string): TabMention[] {
  const results: TabMention[] = [];
  const regex = /(?<![A-Za-z0-9_\\])\$tab:(active|\d+)(?:\(([^)\s]*)\))?/g;

  for (const match of text.matchAll(regex)) {
    const raw = match[0];
    const target = match[1];
    const label = match[2];
    const start = match.index ?? 0;
    const end = start + raw.length;

    if (!target) continue;
    if (target === "active") {
      results.push({ raw, kind: "active", label, start, end });
    } else {
      const tabId = Number.parseInt(target, 10);
      if (Number.isFinite(tabId) && tabId > 0) {
        results.push({ raw, kind: "id", tabId, label, start, end });
      }
    }
  }

  return results;
}

/**
 * Extract an active `$...` completion token right before the cursor.
 * Returns null if cursor is not inside a `$` mention candidate, or if the token
 * is already a completed `$tab:<id>(...)` token.
 */
export function extractDollarCompletionToken(
  textBeforeCursor: string,
  options?: { allowAfterCjk?: boolean },
): DollarCompletionMatch | null {
  const boundaryClass = options?.allowAfterCjk
    ? "(?:^|[\\s，。．：；！？（）［］｛｝“”‘’…—(\\[{<`\\p{Script=Han}])"
    : "(?:^|[\\s，。．：；！？（）［］｛｝“”‘’…—(\\[{<`])";

  const pattern = new RegExp(`${boundaryClass}(\\$([^\\s$]*))$`, "u");
  const match = textBeforeCursor.match(pattern);
  if (!match) {
    return null;
  }

  const prefix = match[1];
  const query = match[2] ?? "";
  if (!prefix) {
    return null;
  }

  // Already a completed `$tab:123(host)` token -> don't re-open completion.
  if (/^\$tab:\d+\([^)]*\)$/.test(prefix)) {
    return null;
  }

  // Likely a shell variable like `$HOME`, `$PATH`, `${FOO}` (all-uppercase env var >= 2 chars or `${...}`).
  if (query.startsWith("{") || /^[A-Z][A-Z0-9_]{1,}$/.test(query)) {
    return null;
  }

  return { prefix, query };
}

/**
 * Build the zero-escaping scoped CDP WebSocket URL for a specific Chrome tab.
 */
export function buildScopedCdpUrl(host: string, port: number, token: string, tabId: number): string {
  return `ws://${host}:${port}/cdp/${encodeURIComponent(token)}/tab/${tabId}`;
}

/**
 * Build the HTTP discovery base URL for a specific Chrome tab.
 */
export function buildScopedCdpHttpUrl(host: string, port: number, token: string, tabId: number): string {
  return `http://${host}:${port}/cdp/${encodeURIComponent(token)}/tab/${tabId}`;
}

/**
 * Build deterministic `agent-browser` session name for a Chrome tab.
 *
 * `sessionKey` scopes the name to one Pi session, so two Pi sessions driving the same Chrome tab
 * never share an `agent-browser` session and closing one bridge cannot kill the other's session.
 * Omitting it keeps the legacy per-tab name.
 */
export function buildSessionName(tabId: number, sessionKey?: string): string {
  return sessionKey ? `pi-tab-${sessionKey}-${tabId}` : `pi-tab-${tabId}`;
}

/**
 * Build canonical `agent-browser` CLI command prefix for a tab (no shell-special quoting required).
 */
export function buildAgentBrowserPrefix(
  host: string,
  port: number,
  token: string,
  tabId: number,
  sessionKey?: string,
): string {
  const cdpUrl = buildScopedCdpUrl(host, port, token, tabId);
  const session = buildSessionName(tabId, sessionKey);
  return `agent-browser --cdp ${cdpUrl} --session ${session}`;
}

/**
 * Extract Chrome tabIds referenced via `/cdp/<token>/tab/<tabId>` in a shell command.
 */
export function extractTabIdsFromCommand(command: string): number[] {
  const ids = new Set<number>();
  const regex = /\/cdp\/(?:[^/\s]+\/)?tab\/(\d+)\b/g;
  for (const match of command.matchAll(regex)) {
    const rawId = match[1];
    if (!rawId) continue;
    const id = Number.parseInt(rawId, 10);
    if (Number.isFinite(id) && id > 0) {
      ids.add(id);
    }
  }
  return [...ids];
}
