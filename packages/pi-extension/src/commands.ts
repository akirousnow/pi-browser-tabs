import { spawn } from "node:child_process";
import type { AutocompleteItem } from "@earendil-works/pi-tui";
import type {
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { formatTabToken } from "@pi-browser-tabs/protocol";
import type { RelayClient } from "@browser-bridge/relay-client";
import {
  VALID_STATUS_POSITIONS,
  type BrowserStatusController,
  type BrowserStatusPosition,
} from "./status-ui.js";

export interface BrowserSessionController {
  isEnabled(): boolean;
  enable(ctx: ExtensionContext): Promise<boolean>;
  disable(): void;
}

export interface RegisterBrowserCommandOptions {
  pi: ExtensionAPI;
  relayClient: RelayClient;
  checkAgentBrowser: () => Promise<{ installed: boolean; version?: string }>;
  statusUi: BrowserStatusController;
  session: BrowserSessionController;
}

function copyToClipboard(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    const candidates: Array<{ cmd: string; args: string[] }> =
      process.platform === "win32"
        ? [{ cmd: "clip", args: [] }]
        : process.platform === "darwin"
          ? [{ cmd: "pbcopy", args: [] }]
          : [
              { cmd: "wl-copy", args: [] },
              { cmd: "xclip", args: ["-selection", "clipboard"] },
              { cmd: "xsel", args: ["--clipboard", "--input"] },
            ];

    const tryNext = (index: number) => {
      const entry = candidates[index];
      if (!entry) {
        resolve(false);
        return;
      }
      try {
        const child = spawn(entry.cmd, entry.args, {
          stdio: ["pipe", "ignore", "ignore"],
          windowsHide: true,
        });
        child.once("error", () => tryNext(index + 1));
        child.once("close", (code) => {
          if (code === 0) resolve(true);
          else tryNext(index + 1);
        });
        child.stdin.end(text, "utf8");
      } catch {
        tryNext(index + 1);
      }
    };
    tryNext(0);
  });
}

const SUBCOMMANDS: AutocompleteItem[] = [
  { value: "on", label: "on", description: "开启当前会话的 Chrome 标签页桥接与 $ 补全" },
  { value: "off", label: "off", description: "关闭当前会话的 Chrome 标签页桥接与状态指示" },
  { value: "status", label: "status", description: "查看开启状态、Relay、Chrome 扩展与 agent-browser 状态" },
  { value: "tabs", label: "tabs", description: "列出当前 Chrome 标签页并可选插入到输入框" },
  { value: "token", label: "token", description: "显示配对端口与 Relay Token（供 Chrome 扩展使用）" },
  { value: "ui", label: "ui", description: "切换状态显示位置：bottom-left | bottom-right | top-left | top-right | hidden" },
  { value: "attach", label: "attach", description: "手动挂载指定 tabId：/browser attach <tabId>" },
  { value: "detach", label: "detach", description: "释放调试挂载：/browser detach [tabId|all]" },
  { value: "rotate-token", label: "rotate-token", description: "轮换新的 Relay Token（需同步更新 Chrome 扩展）" },
  { value: "restart", label: "restart", description: "重新检测并连接本地 Relay" },
];

const UI_POSITION_LABELS: Record<BrowserStatusPosition, string> = {
  "bottom-left": "bottom-left — 输入框下边框左侧（紧跟模型 / mcp，不额外占行）",
  "bottom-right": "bottom-right — 输入框下边框右侧",
  "top-left": "top-left — 输入框上边框左侧",
  "top-right": "top-right — 输入框上边框右侧",
  hidden: "hidden — 完全隐藏状态指示（仅通过 /browser status 查看）",
};

export function registerBrowserCommand({
  pi,
  relayClient,
  checkAgentBrowser,
  statusUi,
  session,
}: RegisterBrowserCommandOptions): void {
  const notifyDetailedStatus = async (
    ctx: ExtensionCommandContext,
    header?: string,
  ): Promise<void> => {
    const reachable = await relayClient.ensureRelayRunning();
    if (reachable) {
      await relayClient.refreshTabs().catch(() => {});
    }
    const status = relayClient.getStatus();
    statusUi.update(status, reachable);
    const cfg = relayClient.getConfig();
    const ab = await checkAgentBrowser();
    const lines = [
      ...(header ? [header] : []),
      `Relay:          ${reachable ? `在线 (${cfg.host}:${cfg.port}, pid=${status?.pid ?? "?"})` : `离线 (${cfg.host}:${cfg.port})`}`,
      `Chrome 扩展:    ${status?.extensionConnected ? `已连接 (${status.extensionId ?? "unknown"})` : "未连接（执行 /browser token 查看配对码）"}`,
      `授权模式:       ${status?.authMode ?? "unknown"} (空闲自动释放: ${status?.idleDetachMinutes ?? 10} 分钟)`,
      `标签页统计:     共 ${status?.tabCount ?? 0} 个，已挂载 ${status?.attachedTabIds.length ?? 0} 个${status?.attachedTabIds.length ? ` [${status.attachedTabIds.join(", ")}]` : ""}`,
      `agent-browser:  ${ab.installed ? `已安装 (${ab.version ?? "ok"})` : "未检测到（请运行 npm i -g agent-browser）"}`,
    ];
    ctx.ui.notify(lines.join("\n"), status?.extensionConnected ? "info" : "warning");
  };

  pi.registerCommand("browser", {
    description: "开启或管理 Chrome 扩展桥接、Tab 挂载状态、状态栏位置与配对 Token",
    getArgumentCompletions(argumentPrefix) {
      const trimmed = argumentPrefix.trimStart();
      if (trimmed.toLowerCase().startsWith("ui ")) {
        const posPrefix = trimmed.slice(3).trim().toLowerCase();
        const items = VALID_STATUS_POSITIONS.filter((p) => p.startsWith(posPrefix)).map((p) => ({
          value: `ui ${p}`,
          label: p,
          description: UI_POSITION_LABELS[p],
        }));
        return items.length > 0 ? items : null;
      }
      const lower = trimmed.trim().toLowerCase();
      if (!lower) return SUBCOMMANDS;
      const matches = SUBCOMMANDS.filter((c) => c.value.startsWith(lower));
      return matches.length > 0 ? matches : null;
    },
    async handler(rawArgs: string, ctx: ExtensionCommandContext) {
      const parts = rawArgs.trim().split(/\s+/).filter(Boolean);
      const rawSub = parts[0]?.toLowerCase();
      const arg = parts[1];

      // Bare `/browser` enables the extension when off, or displays current status when already on.
      if (!rawSub || rawSub === "on") {
        const wasEnabled = session.isEnabled();
        if (!wasEnabled) {
          await session.enable(ctx);
        }
        const header = wasEnabled
          ? "Browser Tabs 当前已开启（输入 /browser off 可关闭）"
          : "Browser Tabs 已开启（输入 /browser off 可关闭）";
        await notifyDetailedStatus(ctx, header);
        return;
      }

      if (rawSub === "off") {
        if (!session.isEnabled()) {
          ctx.ui.notify("Browser Tabs 当前已处于关闭状态（输入 /browser 可开启）。", "info");
          return;
        }
        session.disable();
        ctx.ui.notify("Browser Tabs 已关闭（输入 /browser 可重新开启）。", "info");
        return;
      }

      if (rawSub === "status") {
        if (!session.isEnabled()) {
          ctx.ui.notify("Browser Tabs: 未开启（默认关闭，输入 /browser 或 /browser on 开启）", "info");
          return;
        }
        await notifyDetailedStatus(ctx, "Browser Tabs: 已开启（输入 /browser off 可关闭）");
        return;
      }

      if (rawSub === "ui") {
        let nextPos: BrowserStatusPosition | undefined;
        if (arg && (VALID_STATUS_POSITIONS as readonly string[]).includes(arg)) {
          nextPos = arg as BrowserStatusPosition;
        } else if (!arg && ctx.hasUI) {
          const current = statusUi.getPosition();
          const picked = await ctx.ui.select(
            `选择 Browser 状态显示位置（当前：${current}）`,
            VALID_STATUS_POSITIONS.map((p) => UI_POSITION_LABELS[p]),
          );
          if (!picked) return;
          const key = picked.split(" — ")[0]?.trim();
          if (key && (VALID_STATUS_POSITIONS as readonly string[]).includes(key)) {
            nextPos = key as BrowserStatusPosition;
          }
        } else {
          ctx.ui.notify(
            `当前位置：${statusUi.getPosition()}\n用法：/browser ui <${VALID_STATUS_POSITIONS.join("|")}>`,
            "warning",
          );
          return;
        }
        if (nextPos) {
          statusUi.setPosition(nextPos);
          ctx.ui.notify(
            `Browser 状态栏位置已切换为：${nextPos}${session.isEnabled() ? "" : "（当前未开启，输入 /browser 开启后生效）"}`,
            "info",
          );
        }
        return;
      }

      if (rawSub === "token") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const cfg = relayClient.getConfig();
        const copied = await copyToClipboard(cfg.token);
        ctx.ui.notify(
          [
            `Relay Address: http://${cfg.host}:${cfg.port}`,
            `Relay Token:   ${cfg.token}${copied ? "  (已自动复制到剪贴板)" : ""}`,
            `Config File:   ${relayClient.getConfigPath()}`,
            `提示：打开 Chrome 扩展 Popup，点击「粘贴并连接」即可完成配对。`,
          ].join("\n"),
          "info",
        );
        return;
      }

      if (rawSub === "rotate-token") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const { config: next, restarted } = await relayClient.rotateTokenAndRestart();
        statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
        const copied = await copyToClipboard(next.token);
        ctx.ui.notify(
          [
            `已轮换新 Token：${next.token}${copied ? "  (已自动复制到剪贴板)" : ""}`,
            `Relay 重启状态：${restarted ? "已热重启并生效" : "重启失败，请运行 /browser restart"}`,
            `请在 Chrome 扩展 Popup 中点击「粘贴并连接」同步新 Token。`,
          ].join("\n"),
          restarted ? "info" : "warning",
        );
        return;
      }

      if (rawSub === "restart") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const ok = await relayClient.restartRelay();
        statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
        ctx.ui.notify(
          ok
            ? `本地 Relay 已重启并连接 (${relayClient.getBaseHttpUrl()})`
            : "无法重启或连接本地 Relay，请检查端口占用",
          ok ? "info" : "error",
        );
        return;
      }

      if (rawSub === "tabs") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const reachable = await relayClient.ensureRelayRunning();
        if (!reachable) {
          ctx.ui.notify("本地 Relay 未运行。", "error");
          return;
        }
        const { tabs, status } = await relayClient.refreshTabs();
        if (!status.extensionConnected) {
          ctx.ui.notify("Chrome 扩展尚未连接。请运行 /browser token 并在 Chrome 扩展中完成配对。", "warning");
          return;
        }
        if (tabs.length === 0) {
          ctx.ui.notify("当前未检测到打开的 Chrome 标签页。", "info");
          return;
        }

        const selectable = tabs.filter((t) => !t.restricted);
        if (ctx.hasUI && selectable.length > 0) {
          const options = selectable.map((t) => {
            const flags = [
              t.attached ? "●已挂载" : "",
              t.active ? "★当前" : "",
              status.authMode === "manual-allowlist" ? (t.allowed ? "✓允许" : "✗未授权") : "",
            ]
              .filter(Boolean)
              .join(" ");
            return `[#${t.tabId}] ${flags ? `(${flags}) ` : ""}${t.title || "(无标题)"} — ${t.url}`;
          });
          const picked = await ctx.ui.select("选择一个 Chrome Tab 插入到输入框", options);
          if (picked) {
            const idMatch = picked.match(/^\[#(\d+)\]/);
            const pickedTab = idMatch?.[1]
              ? selectable.find((t) => t.tabId === Number.parseInt(idMatch[1]!, 10))
              : undefined;
            if (pickedTab) {
              ctx.ui.pasteToEditor(`${formatTabToken(pickedTab)} `);
            }
          }
          return;
        }

        const summary = tabs
          .map((t) => `- [#${t.tabId}] ${t.attached ? "●" : "○"} ${t.active ? "★ " : ""}${t.title} (${t.url})`)
          .join("\n");
        ctx.ui.notify(summary, "info");
        return;
      }

      if (rawSub === "attach") {
        const tabId = arg ? Number.parseInt(arg, 10) : NaN;
        if (!Number.isFinite(tabId) || tabId <= 0) {
          ctx.ui.notify("用法：/browser attach <tabId>", "warning");
          return;
        }
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const res = await relayClient.attachTab(tabId);
        if (res.ok) {
          ctx.ui.notify(`已挂载 Tab #${tabId}\nCDP: ${res.cdpUrl}`, "info");
        } else {
          ctx.ui.notify(`挂载失败 [${res.errorCode}]: ${res.error}`, "error");
        }
        return;
      }

      if (rawSub === "detach") {
        if (!session.isEnabled()) {
          ctx.ui.notify("Browser Tabs 当前未开启，输入 /browser 开启后可管理标签页挂载。", "warning");
          return;
        }
        if (!arg || arg === "all") {
          const detached = await relayClient.detachAll();
          ctx.ui.notify(
            detached.length > 0
              ? `已断开 ${detached.length} 个标签页的调试挂载：[${detached.join(", ")}]`
              : "当前没有已挂载的标签页。",
            "info",
          );
          return;
        }
        const tabId = Number.parseInt(arg, 10);
        if (!Number.isFinite(tabId) || tabId <= 0) {
          ctx.ui.notify("用法：/browser detach [tabId|all]", "warning");
          return;
        }
        const ok = await relayClient.detachTab(tabId);
        ctx.ui.notify(ok ? `已释放 Tab #${tabId} 的调试挂载` : `Tab #${tabId} 未处于挂载状态`, "info");
        return;
      }

      ctx.ui.notify(
        "未知子命令。可用：on | off | status | tabs | token | ui | attach | detach | rotate-token | restart",
        "warning",
      );
    },
  });
}
