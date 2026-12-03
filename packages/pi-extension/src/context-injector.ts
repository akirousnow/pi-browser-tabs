import {
  buildAgentBrowserPrefix,
  isCapabilityToken,
  parseTabMentions,
  type TabInfo,
  type TabMention,
} from "@pi-browser-tabs/protocol";
import type { RelayClient } from "./relay-client.js";

export interface ResolvedTabMention {
  mention: TabMention;
  tab?: TabInfo;
  attached: boolean;
  commandPrefix?: string;
  error?: string;
}

export interface BrowserContextBuildResult {
  hasMentions: boolean;
  resolved: ResolvedTabMention[];
  contextText?: string;
  warnings: string[];
}

export async function resolvePromptBrowserContext(
  prompt: string,
  relayClient: RelayClient,
  options?: {
    agentBrowserInstalled?: boolean;
    onTabReferenced?: (tabId: number) => void;
    /** Per-Pi-session key that scopes the `agent-browser` session name. */
    sessionKey?: string;
  },
): Promise<BrowserContextBuildResult> {
  const mentions = parseTabMentions(prompt);
  if (mentions.length === 0) {
    return { hasMentions: false, resolved: [], warnings: [] };
  }

  const warnings: string[] = [];
  const relayOk = await relayClient.ensureRelayRunning();
  if (!relayOk) {
    const errMsg = "Local Pi Browser Relay is not running and could not be started.";
    warnings.push(errMsg);
    return {
      hasMentions: true,
      resolved: mentions.map((mention) => ({ mention, attached: false, error: errMsg })),
      warnings,
      contextText: formatBrowserContextMessage(
        mentions.map((mention) => ({ mention, attached: false, error: errMsg })),
        options,
      ),
    };
  }

  let status = relayClient.getStatus();
  let tabs = relayClient.getTabs();
  try {
    const fresh = await relayClient.refreshTabs();
    tabs = fresh.tabs;
    status = fresh.status;
  } catch {
    // Use cached snapshot if refresh fails transiently
  }

  if (!status?.extensionConnected) {
    const errMsg =
      "Chrome extension is not connected to the local relay. Ask the user to load the extension and configure the token via `/browser token`.";
    warnings.push(errMsg);
    const resolved = mentions.map((mention) => ({ mention, attached: false, error: errMsg }));
    return {
      hasMentions: true,
      resolved,
      warnings,
      contextText: formatBrowserContextMessage(resolved, options),
    };
  }

  const config = relayClient.getConfig();
  const seenTabIds = new Set<number>();
  const resolved: ResolvedTabMention[] = [];

  for (const mention of mentions) {
    const tab =
      mention.kind === "active"
        ? relayClient.getActiveTab()
        : tabs.find((t) => t.tabId === mention.tabId);

    if (!tab) {
      const error =
        mention.kind === "active"
          ? "No attachable active Chrome tab found."
          : `Chrome tab #${mention.tabId} not found (it may have been closed).`;
      warnings.push(error);
      resolved.push({ mention, attached: false, error });
      continue;
    }

    // Deduplicate same tab referenced multiple times in one prompt
    if (seenTabIds.has(tab.tabId)) {
      continue;
    }
    seenTabIds.add(tab.tabId);

    if (tab.restricted) {
      const error = `Chrome tab #${tab.tabId} (${tab.url}) is restricted: ${tab.restrictedReason ?? "browser policy"}.`;
      warnings.push(error);
      resolved.push({ mention, tab, attached: false, error });
      continue;
    }

    if (status.authMode === "manual-allowlist" && !tab.allowed) {
      const error = `Chrome tab #${tab.tabId} is not allowed in manual-allowlist mode. Enable it in the Chrome extension popup first.`;
      warnings.push(error);
      resolved.push({ mention, tab, attached: false, error });
      continue;
    }

    // Mode 1A: On-demand automatic attach right before the agent runs
    const attachRes = await relayClient.attachTab(tab.tabId);
    if (!attachRes.ok) {
      const error = `[${attachRes.errorCode ?? "ATTACH_FAILED"}] ${attachRes.error ?? "Failed to attach tab"}`;
      warnings.push(`Tab #${tab.tabId}: ${error}`);
      resolved.push({ mention, tab, attached: false, error });
      continue;
    }

    // Only a short-lived per-tab capability token may reach the model: the master relay token
    // must never leak into LLM context or shell history, so a missing cap means "unavailable".
    const scopedToken = attachRes.cdpToken;
    if (!isCapabilityToken(scopedToken)) {
      const error =
        "[UNAUTHORIZED] Relay did not return a per-tab capability token; refusing to use the master relay token.";
      warnings.push(`Tab #${tab.tabId}: ${error}`);
      resolved.push({ mention, tab, attached: false, error });
      continue;
    }

    options?.onTabReferenced?.(tab.tabId);

    resolved.push({
      mention,
      tab: attachRes.tab ?? { ...tab, attached: true },
      attached: true,
      commandPrefix: buildAgentBrowserPrefix(
        config.host,
        config.port,
        scopedToken,
        tab.tabId,
        options?.sessionKey,
      ),
    });
  }

  return {
    hasMentions: true,
    resolved,
    warnings,
    contextText: formatBrowserContextMessage(resolved, options),
  };
}

export function formatBrowserContextMessage(
  resolved: ResolvedTabMention[],
  options?: { agentBrowserInstalled?: boolean },
): string {
  const lines: string[] = [
    "<browser_tabs_context>",
    "The user referenced live Chrome browser tab(s) using `$tab:<id>` mentions.",
    "Use your built-in shell tool (`bash` or `powershell`) to control these tab(s) via the `agent-browser` CLI.",
    "Each tab command prefix below uses a per-tab Scoped CDP endpoint that isolates control strictly to that Chrome tab and safely ignores `Browser.close` so the user's real browser is never closed.",
    "",
  ];

  if (options?.agentBrowserInstalled === false) {
    lines.push(
      "WARNING: `agent-browser` CLI was not detected in PATH. Inform the user to install it (`npm i -g agent-browser`) or check PATH before running commands.",
      "",
    );
  }

  lines.push("Referenced Chrome tabs:");
  for (const item of resolved) {
    if (item.tab && item.attached && item.commandPrefix) {
      lines.push(
        `- ${item.mention.raw} -> Tab #${item.tab.tabId} [attached${item.tab.active ? ", active" : ""}]`,
        `  Title: ${item.tab.title || "(untitled)"}`,
        `  URL: ${item.tab.url}`,
        `  Command prefix: ${item.commandPrefix}`,
      );
    } else if (item.tab) {
      lines.push(
        `- ${item.mention.raw} -> Tab #${item.tab.tabId} [UNAVAILABLE]`,
        `  Title: ${item.tab.title || "(untitled)"}`,
        `  URL: ${item.tab.url}`,
        `  Error: ${item.error ?? "Unable to attach"}`,
      );
    } else {
      lines.push(`- ${item.mention.raw} -> [UNAVAILABLE] ${item.error ?? "Tab not found"}`);
    }
  }

  lines.push(
    "",
    "Recommended `agent-browser` workflow:",
    "1. Always include the exact tab command prefix (`--cdp <scoped-ws-url> --session <name>`) on every `agent-browser` call, using the `<name>` printed above. The URL uses a short-lived capability token scoped strictly to that single tab.",
    "2. Inspect interactive elements first: `<prefix> snapshot -i` (returns compact accessibility tree with `@e1`, `@e2`, ... refs).",
    "3. Interact using refs: `<prefix> click @e2`, `<prefix> fill @e3 \"value\"`, `<prefix> press Enter`, `<prefix> get text @e1`, `<prefix> eval \"...\"`.",
    "4. To visually inspect page layout or UI issues, capture a screenshot (`<prefix> screenshot <temp-path>.png`) and inspect the image with your `read` tool.",
    "5. Re-run `<prefix> snapshot -i` after any navigation or DOM state change before reusing refs.",
    "</browser_tabs_context>",
  );

  return lines.join("\n");
}
