import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter } from "@earendil-works/pi-tui";
import { buildSessionName, extractTabIdsFromCommand } from "@pi-browser-tabs/protocol";
import { createBrowserTabAutocompleteProvider } from "./autocomplete.js";
import { registerBrowserCommand } from "./commands.js";
import { resolvePromptBrowserContext } from "./context-injector.js";
import { RelayClient } from "@browser-bridge/relay-client";
import { createBrowserStatusController } from "./status-ui.js";

const AGENT_BROWSER_NEG_CACHE_MS = 30_000;

function spawnAgentBrowserSessionClose(sessionName: string): void {
  try {
    const child = spawn("agent-browser", ["--session", sessionName, "close"], {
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

export interface PiBrowserTabsDeps {
  /** Injected relay client. Production uses a real {@link RelayClient}. */
  relayClient?: RelayClient;
  /** Closes an `agent-browser` session by name. Production spawns the CLI. */
  closeAgentBrowserSession?: (sessionName: string) => void;
}

export default function piBrowserTabsExtension(pi: ExtensionAPI, deps?: PiBrowserTabsDeps): void {
  // One random key per Pi session: two Pi sessions driving the same Chrome tab must never share an
  // `agent-browser` session, otherwise one closing its bridge kills the other's live session.
  const sessionKey = crypto.randomBytes(4).toString("hex");
  const closeAgentBrowserSession = deps?.closeAgentBrowserSession ?? spawnAgentBrowserSessionClose;
  const cleanupAgentBrowserSession = (tabId: number): void => {
    closeAgentBrowserSession(buildSessionName(tabId, sessionKey));
  };

  let activeCtx: ExtensionContext | null = null;
  let enabled = false;
  let sessionBound = false;
  /** Bumped on every enable/disable/shutdown so stale async flows can detect they lost ownership. */
  let generation = 0;
  let enableInFlight: { generation: number; promise: Promise<boolean> } | null = null;
  let agentBrowserCheckCache: { installed: boolean; version?: string; checkedAt: number } | null =
    null;
  const tabMruMap = new Map<number, number>();
  const usedSessionTabIds = new Set<number>();

  const markTabUsed = (tabId: number): void => {
    tabMruMap.set(tabId, Date.now());
    usedSessionTabIds.add(tabId);
  };

  const cleanupUsedAgentBrowserSessions = (): void => {
    for (const tabId of usedSessionTabIds) {
      cleanupAgentBrowserSession(tabId);
    }
    usedSessionTabIds.clear();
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

  const relayClient =
    deps?.relayClient ??
    new RelayClient({
      listeners: {
        onStatusChange: (status, reachable) => {
          if (enabled) {
            statusUi.update(status, reachable);
          }
        },
        onTabRemoved: (tabId) => {
          tabMruMap.delete(tabId);
          if (usedSessionTabIds.delete(tabId)) {
            cleanupAgentBrowserSession(tabId);
          }
        },
        onDebuggerDetached: (tabId, reason) => {
          if (enabled && activeCtx?.hasUI && reason !== "canceled_by_user") {
            activeCtx.ui.notify(`Chrome Tab #${tabId} 调试连接已断开 (${reason})`, "info");
          }
        },
      },
    });

  const uiConfigPath = path.join(path.dirname(relayClient.getConfigPath()), "ui.json");
  statusUi = createBrowserStatusController(pi, uiConfigPath, { enabled: false });

  const session = {
    isEnabled: () => enabled,
    enable: async (ctx: ExtensionContext): Promise<boolean> => {
      activeCtx = ctx;
      if (!sessionBound) {
        statusUi.bindSession(ctx);
        sessionBound = true;
      }
      if (enabled && !enableInFlight) {
        statusUi.setEnabled(true);
        statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
        return relayClient.isRelayReachable();
      }
      const pending = enableInFlight;
      if (pending) {
        return pending.promise;
      }

      enabled = true;
      const my = ++generation;
      statusUi.setEnabled(true);
      statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());

      const promise = (async () => {
        try {
          const reachable = await relayClient.start();
          // A newer enable/disable owns the session now: never touch UI or state on its behalf.
          if (!enabled || my !== generation) {
            return false;
          }
          statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
          return reachable;
        } finally {
          if (enableInFlight?.generation === my) {
            enableInFlight = null;
          }
        }
      })();
      enableInFlight = { generation: my, promise };
      return promise;
    },
    disable: (): void => {
      generation += 1;
      enabled = false;
      enableInFlight = null;
      cleanupUsedAgentBrowserSessions();
      relayClient.dispose();
      statusUi.setEnabled(false);
      statusUi.update(null, false);
    },
  };

  registerBrowserCommand({
    pi,
    relayClient,
    checkAgentBrowser,
    statusUi,
    session,
  });

  pi.on("session_start", async (_event, ctx) => {
    activeCtx = ctx;
    statusUi.bindSession(ctx);
    sessionBound = true;

    if (ctx.hasUI) {
      ctx.ui.addAutocompleteProvider((current) =>
        createBrowserTabAutocompleteProvider(current, {
          isEnabled: () => enabled,
          getTabs: () => relayClient.getTabs(),
          getActiveTab: () => relayClient.getActiveTab(),
          getAuthMode: () => relayClient.getStatus()?.authMode ?? "on-demand",
          getLastUsedAt: (tabId) => tabMruMap.get(tabId) ?? 0,
          fuzzyFilter,
        }),
      );
    }
  });

  pi.on("before_agent_start", async (event, ctx) => {
    activeCtx = ctx;
    if (!enabled || event.messageType !== "user") {
      return;
    }

    const ab = await checkAgentBrowser();
    const result = await resolvePromptBrowserContext(event.prompt, relayClient, {
      agentBrowserInstalled: ab.installed,
      onTabReferenced: markTabUsed,
      sessionKey,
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
    if (!enabled) {
      return;
    }
    if (event.toolName !== "bash" && event.toolName !== "powershell") {
      return;
    }
    const command = typeof event.input.command === "string" ? event.input.command : "";
    if (!command || !command.includes("agent-browser")) {
      return;
    }
    const tabIds = extractTabIdsFromCommand(command);
    if (tabIds.length === 0) return;

    const my = generation;
    const status = relayClient.getStatus();
    if (status?.extensionConnected && status.authMode === "on-demand") {
      for (const tabId of tabIds) {
        await relayClient.attachTab(tabId).catch(() => {});
        // Off/on during the attach means this flow no longer owns the session: do not register the
        // tab as used, or a later /browser off would close a session it never opened.
        if (!enabled || my !== generation) return;
        markTabUsed(tabId);
      }
    }
  });

  pi.on("session_shutdown", async () => {
    generation += 1;
    enabled = false;
    enableInFlight = null;
    sessionBound = false;
    cleanupUsedAgentBrowserSessions();
    statusUi.dispose();
    relayClient.dispose();
    activeCtx = null;
  });
}
