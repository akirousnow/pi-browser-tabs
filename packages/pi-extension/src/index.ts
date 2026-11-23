import { spawn } from "node:child_process";
import path from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter } from "@earendil-works/pi-tui";
import { buildSessionName, extractTabIdsFromCommand } from "@pi-browser-tabs/protocol";
import { createBrowserTabAutocompleteProvider } from "./autocomplete.js";
import { registerBrowserCommand } from "./commands.js";
import { resolvePromptBrowserContext } from "./context-injector.js";
import { RelayClient } from "./relay-client.js";
import { createBrowserStatusController } from "./status-ui.js";

const AGENT_BROWSER_NEG_CACHE_MS = 30_000;

function cleanupAgentBrowserSession(tabId: number): void {
  try {
    const child = spawn("agent-browser", ["--session", buildSessionName(tabId), "close"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.once("error", () => {});
    child.unref();
  } catch {
    // Best-effort orphan session cleanup
  }
}

export default function piBrowserTabsExtension(pi: ExtensionAPI): void {
  let activeCtx: ExtensionContext | null = null;
  let agentBrowserCheckCache: { installed: boolean; version?: string; checkedAt: number } | null =
    null;
  const tabMruMap = new Map<number, number>();
  const usedSessionTabIds = new Set<number>();

  const markTabUsed = (tabId: number): void => {
    tabMruMap.set(tabId, Date.now());
    usedSessionTabIds.add(tabId);
  };

  const checkAgentBrowser = async (): Promise<{ installed: boolean; version?: string }> => {
    if (
      agentBrowserCheckCache &&
      (agentBrowserCheckCache.installed ||
        Date.now() - agentBrowserCheckCache.checkedAt < AGENT_BROWSER_NEG_CACHE_MS)
    ) {
      return agentBrowserCheckCache;
    }
    try {
      const res = await pi.exec("agent-browser", ["--version"], { timeout: 4_000 });
      if (res.code === 0) {
        agentBrowserCheckCache = {
          installed: true,
          version: res.stdout.trim() || res.stderr.trim() || "installed",
          checkedAt: Date.now(),
        };
        return agentBrowserCheckCache;
      }
    } catch {
      // Not found in PATH
    }
    agentBrowserCheckCache = { installed: false, checkedAt: Date.now() };
    return agentBrowserCheckCache;
  };

  let statusUi: ReturnType<typeof createBrowserStatusController>;

  const relayClient = new RelayClient({
    listeners: {
      onStatusChange: (status, reachable) => {
        statusUi.update(status, reachable);
      },
      onTabRemoved: (tabId) => {
        tabMruMap.delete(tabId);
        if (usedSessionTabIds.delete(tabId)) {
          cleanupAgentBrowserSession(tabId);
        }
      },
      onDebuggerDetached: (tabId, reason) => {
        if (activeCtx?.hasUI && reason !== "canceled_by_user") {
          activeCtx.ui.notify(`Chrome Tab #${tabId} 调试连接已断开 (${reason})`, "info");
        }
      },
    },
  });

  const uiConfigPath = path.join(path.dirname(relayClient.getConfigPath()), "ui.json");
  statusUi = createBrowserStatusController(pi, uiConfigPath);

  registerBrowserCommand(pi, relayClient, checkAgentBrowser, statusUi);

  pi.on("session_start", async (_event, ctx) => {
    activeCtx = ctx;
    statusUi.bindSession(ctx);
    statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());

    if (ctx.hasUI) {
      ctx.ui.addAutocompleteProvider((current) =>
        createBrowserTabAutocompleteProvider(current, {
          getTabs: () => relayClient.getTabs(),
          getActiveTab: () => relayClient.getActiveTab(),
          getAuthMode: () => relayClient.getStatus()?.authMode ?? "on-demand",
          getLastUsedAt: (tabId) => tabMruMap.get(tabId) ?? 0,
          fuzzyFilter,
        }),
      );
    }

    void relayClient.start().then(() => {
      statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
    });
  });

  pi.on("before_agent_start", async (event, ctx) => {
    activeCtx = ctx;
    if (event.messageType !== "user") {
      return;
    }

    const ab = await checkAgentBrowser();
    const result = await resolvePromptBrowserContext(event.prompt, relayClient, {
      agentBrowserInstalled: ab.installed,
      onTabReferenced: markTabUsed,
    });

    if (!result.hasMentions || !result.contextText) {
      return;
    }

    if (ctx.hasUI && result.warnings.length > 0) {
      ctx.ui.notify(`Browser Tab 提示：\n${result.warnings.join("\n")}`, "warning");
    }

    return {
      message: {
        customType: "pi-browser-tabs-context",
        content: result.contextText,
        display: false,
        details: {
          resolvedTabs: result.resolved.map((r) => ({
            raw: r.mention.raw,
            tabId: r.tab?.tabId,
            url: r.tab?.url,
            attached: r.attached,
            error: r.error,
          })),
        },
      },
    };
  });

  // Safety net for Option 3B: if LLM dynamically references another tab via `/cdp/.../tab/<id>` in bash/powershell,
  // proactively ensure it is attached in on-demand mode before shell execution.
  pi.on("tool_call", async (event) => {
    if (event.toolName !== "bash" && event.toolName !== "powershell") {
      return;
    }
    const command = typeof event.input.command === "string" ? event.input.command : "";
    if (!command || !command.includes("agent-browser")) {
      return;
    }
    const tabIds = extractTabIdsFromCommand(command);
    if (tabIds.length === 0) return;

    const status = relayClient.getStatus();
    if (status?.extensionConnected && status.authMode === "on-demand") {
      for (const tabId of tabIds) {
        markTabUsed(tabId);
        await relayClient.attachTab(tabId).catch(() => {});
      }
    }
  });

  pi.on("session_shutdown", async () => {
    for (const tabId of usedSessionTabIds) {
      cleanupAgentBrowserSession(tabId);
    }
    usedSessionTabIds.clear();
    statusUi.dispose();
    relayClient.dispose();
    activeCtx = null;
  });
}
