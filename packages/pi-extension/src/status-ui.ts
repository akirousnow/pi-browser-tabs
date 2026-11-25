import fs from "node:fs";
import path from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { RelayStatus } from "@pi-browser-tabs/protocol";

export type BrowserStatusPosition =
  | "bottom-left"
  | "bottom-right"
  | "top-left"
  | "top-right"
  | "hidden";

export const VALID_STATUS_POSITIONS: readonly BrowserStatusPosition[] = [
  "bottom-left",
  "bottom-right",
  "top-left",
  "top-right",
  "hidden",
];

type OpenTuiPosition =
  | { row: 1 | 2; side: "left" | "right"; edge?: "start" | "end" }
  | { before: string }
  | { after: string };

const SEGMENT_KEY = "pi-browser-tabs:status";
const FALLBACK_STATUS_KEY = "browser-tabs";
const FALLBACK_DELAY_MS = 200;

function toOpenTuiPosition(pos: Exclude<BrowserStatusPosition, "hidden">): OpenTuiPosition {
  switch (pos) {
    case "bottom-left":
      return { after: "model" };
    case "bottom-right":
      return { row: 2, side: "right", edge: "end" };
    case "top-left":
      return { row: 1, side: "left", edge: "end" };
    case "top-right":
      return { row: 1, side: "right", edge: "start" };
  }
}

export function formatInlineStatus(
  status: RelayStatus | null,
  relayReachable: boolean,
): { text: string; compactText: string } {
  if (!relayReachable) {
    return {
      text: "\x1b[90m○ Chrome\x1b[0m",
      compactText: "\x1b[90m○\x1b[0m",
    };
  }
  if (!status?.extensionConnected) {
    return {
      text: "\x1b[33m○ Chrome\x1b[0m",
      compactText: "\x1b[33m○\x1b[0m",
    };
  }
  const attached = status.attachedTabIds.length;
  if (attached > 0) {
    return {
      text: `\x1b[36m●\x1b[0m Chrome ${status.tabCount} (\x1b[36m${attached}\x1b[0m)`,
      compactText: `\x1b[36m●\x1b[0m ${status.tabCount}/${attached}`,
    };
  }
  return {
    text: `\x1b[32m●\x1b[0m Chrome ${status.tabCount}`,
    compactText: `\x1b[32m●\x1b[0m ${status.tabCount}`,
  };
}

export function loadStatusPosition(uiConfigPath: string): BrowserStatusPosition {
  try {
    const raw = JSON.parse(fs.readFileSync(uiConfigPath, "utf8")) as { position?: unknown };
    if (
      typeof raw.position === "string" &&
      (VALID_STATUS_POSITIONS as readonly string[]).includes(raw.position)
    ) {
      return raw.position as BrowserStatusPosition;
    }
  } catch {
    // Default when file does not exist
  }
  return "bottom-left";
}

export function saveStatusPosition(uiConfigPath: string, position: BrowserStatusPosition): void {
  try {
    fs.mkdirSync(path.dirname(uiConfigPath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(uiConfigPath, `${JSON.stringify({ position }, null, 2)}\n`, "utf8");
  } catch {
    // Best-effort persistence
  }
}

export interface BrowserStatusController {
  bindSession(ctx: ExtensionContext): void;
  update(status: RelayStatus | null, relayReachable: boolean): void;
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  getPosition(): BrowserStatusPosition;
  setPosition(position: BrowserStatusPosition): void;
  isUsingOpenTui(): boolean;
  dispose(): void;
}

export function createBrowserStatusController(
  pi: ExtensionAPI,
  uiConfigPath: string,
  options?: { enabled?: boolean },
): BrowserStatusController {
  let ctx: ExtensionContext | undefined;
  let openTuiLifecycle: string | undefined;
  let fallbackReady = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
  let position: BrowserStatusPosition = loadStatusPosition(uiConfigPath);
  let enabled = options?.enabled ?? true;
  let hasRendered = false;
  let lastStatus: RelayStatus | null = null;
  let lastReachable = false;

  const clearFallbackTimer = () => {
    if (fallbackTimer !== undefined) {
      clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
    }
  };

  const clearRendered = (targetCtx = ctx, targetLifecycle = openTuiLifecycle) => {
    if (targetLifecycle !== undefined) {
      pi.events.emit("open-tui:footer:remove", {
        key: SEGMENT_KEY,
        lifecycle: targetLifecycle,
      });
    }
    targetCtx?.ui.setStatus(FALLBACK_STATUS_KEY, undefined);
    hasRendered = false;
  };

  const publish = () => {
    if (!ctx?.hasUI) return;

    if (!enabled) {
      if (hasRendered) {
        clearRendered();
      }
      return;
    }

    if (position === "hidden") {
      clearRendered();
      return;
    }

    const { text, compactText } = formatInlineStatus(lastStatus, lastReachable);

    // Prefer pi-open-tui inline editor-border segment (zero extra vertical rows!).
    if (openTuiLifecycle !== undefined) {
      ctx.ui.setStatus(FALLBACK_STATUS_KEY, undefined);
      pi.events.emit("open-tui:footer:set", {
        lifecycle: openTuiLifecycle,
        key: SEGMENT_KEY,
        position: toOpenTuiPosition(position),
        text,
        compactText,
        order: 20,
        priority: -1,
      });
      hasRendered = true;
      return;
    }

    // Wait briefly during startup so we don't flash an extra row while pi-open-tui mounts.
    if (!fallbackReady) {
      return;
    }

    ctx.ui.setStatus(FALLBACK_STATUS_KEY, text);
    hasRendered = true;
  };

  // Register listener during extension load per pi-open-tui footer-segments protocol.
  pi.events.on("open-tui:footer:state", (data) => {
    if (!ctx || data === null || typeof data !== "object" || !("available" in data)) return;
    const record = data as { available?: unknown; lifecycle?: unknown };
    if (
      record.available === true &&
      typeof record.lifecycle === "string" &&
      record.lifecycle.length > 0
    ) {
      if (openTuiLifecycle === record.lifecycle) return;
      openTuiLifecycle = record.lifecycle;
      clearFallbackTimer();
      fallbackReady = false;
      publish();
    } else if (record.available === false) {
      if (openTuiLifecycle === undefined) return;
      openTuiLifecycle = undefined;
      fallbackReady = true;
      publish();
    }
  });

  return {
    bindSession(nextCtx: ExtensionContext) {
      ctx = nextCtx;
      if (!nextCtx.hasUI || nextCtx.mode !== "tui") return;
      fallbackReady = false;
      clearFallbackTimer();
      // Query pi-open-tui synchronously first.
      pi.events.emit("open-tui:footer:query", undefined);
      if (openTuiLifecycle === undefined) {
        fallbackTimer = setTimeout(() => {
          fallbackTimer = undefined;
          fallbackReady = true;
          publish();
        }, FALLBACK_DELAY_MS);
        fallbackTimer.unref();
      } else {
        publish();
      }
    },

    update(status: RelayStatus | null, relayReachable: boolean) {
      lastStatus = status;
      lastReachable = relayReachable;
      publish();
    },

    isEnabled(): boolean {
      return enabled;
    },

    setEnabled(next: boolean) {
      if (enabled === next) {
        if (enabled) publish();
        return;
      }
      enabled = next;
      publish();
    },

    getPosition(): BrowserStatusPosition {
      return position;
    },

    setPosition(next: BrowserStatusPosition) {
      position = next;
      saveStatusPosition(uiConfigPath, next);
      publish();
    },

    isUsingOpenTui(): boolean {
      return openTuiLifecycle !== undefined;
    },

    dispose() {
      clearFallbackTimer();
      const prevCtx = ctx;
      const prevLifecycle = openTuiLifecycle;
      ctx = undefined;
      openTuiLifecycle = undefined;
      fallbackReady = false;
      clearRendered(prevCtx, prevLifecycle);
    },
  };
}
