import {
  PROTOCOL_VERSION,
  evaluateTabAuthorization,
  isUrlRestricted,
  type CdpTargetInfo,
  type ErrorCode,
  type ExtToRelayMessage,
  type RelayToExtMessage,
  type RelayToExtRpcRequest,
  type TabInfo,
} from "@pi-browser-tabs/protocol";
import {
  DEFAULT_SETTINGS,
  loadSessionState,
  loadSettings,
  saveSessionState,
  saveSettings,
  type ExtensionSettings,
} from "./storage.js";

const KEEPALIVE_ALARM = "pi-browser-tabs-keepalive";
const DEBUGGER_PROTOCOL_VERSION = "1.3";
const MENU_TOGGLE_ALLOW = "pi-browser-toggle-allow";
const MENU_DETACH_TAB = "pi-browser-detach-tab";
const EVENT_NUDGE_COOLDOWN_MS = 3_000;

let settings: ExtensionSettings = { ...DEFAULT_SETTINGS };
const attachedTabIds = new Set<number>();
const allowedTabIds = new Set<number>();

let ws: WebSocket | null = null;
let connecting = false;
let lastError: string | undefined;
let reconnectAttempt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let lastEventNudgeAt = 0;
let initialized = false;

function detectBrowserVersion(): { userAgent: string; browserProduct: string } {
  const ua = typeof navigator !== "undefined" && navigator.userAgent ? navigator.userAgent : "";
  const match = ua.match(/Chrome\/([\d.]+)/);
  const browserProduct = match?.[1] ? `Chrome/${match[1]}` : "Chrome/158.0.0.0";
  return {
    userAgent:
      ua ||
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ${browserProduct} Safari/537.36`,
    browserProduct,
  };
}

function nudgeReconnectFromEvent(): void {
  if (!settings.enabled || !settings.token || isConnected() || connecting) return;
  const now = Date.now();
  if (now - lastEventNudgeAt < EVENT_NUDGE_COOLDOWN_MS) return;
  lastEventNudgeAt = now;
  reconnectAttempt = 0;
  void connectToRelay();
}

function isConnected(): boolean {
  return ws !== null && ws.readyState === WebSocket.OPEN;
}

function sendMsg(msg: ExtToRelayMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

async function persistSession(): Promise<void> {
  await saveSessionState({
    attachedTabIds: [...attachedTabIds],
    allowedTabIds: [...allowedTabIds],
  });
}

function updateBadge(): void {
  if (!settings.enabled || !settings.token) {
    void chrome.action.setBadgeText({ text: "CFG" });
    void chrome.action.setBadgeBackgroundColor({ color: "#6b7280" });
    return;
  }
  if (!isConnected()) {
    void chrome.action.setBadgeText({ text: "OFF" });
    void chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });
    return;
  }
  if (attachedTabIds.size > 0) {
    void chrome.action.setBadgeText({ text: String(attachedTabIds.size) });
    void chrome.action.setBadgeBackgroundColor({ color: "#2563eb" });
    return;
  }
  void chrome.action.setBadgeText({ text: "ON" });
  void chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
}

function chromeTabToTabInfo(tab: chrome.tabs.Tab): TabInfo | null {
  if (typeof tab.id !== "number" || tab.id < 0) return null;
  const url = tab.url ?? tab.pendingUrl ?? "";
  const restriction = isUrlRestricted(url, settings.blockedDomains);
  return {
    tabId: tab.id,
    windowId: tab.windowId ?? 0,
    openerTabId: typeof tab.openerTabId === "number" ? tab.openerTabId : undefined,
    index: tab.index ?? 0,
    title: tab.title ?? "",
    url,
    active: Boolean(tab.active),
    pinned: Boolean(tab.pinned),
    incognito: Boolean(tab.incognito),
    favIconUrl: tab.favIconUrl,
    status: tab.status,
    attached: attachedTabIds.has(tab.id),
    allowed: allowedTabIds.has(tab.id),
    restricted: restriction.restricted,
    restrictedReason: restriction.reason,
  };
}

async function collectAllTabs(): Promise<TabInfo[]> {
  const rawTabs = await chrome.tabs.query({});
  const result: TabInfo[] = [];
  for (const tab of rawTabs) {
    const info = chromeTabToTabInfo(tab);
    if (info) result.push(info);
  }
  return result;
}

async function syncAllTabsToRelay(): Promise<void> {
  if (!isConnected()) return;
  const tabs = await collectAllTabs();
  sendMsg({ type: "tabs.sync", tabs });
}

async function syncSingleTabToRelay(tabId: number): Promise<void> {
  if (!isConnected()) return;
  try {
    const tab = await chrome.tabs.get(tabId);
    const info = chromeTabToTabInfo(tab);
    if (info) {
      sendMsg({ type: "tab.updated", tab: info });
    }
  } catch {
    // Tab may have been closed concurrently
  }
}

async function reconcileAttachedTargets(): Promise<void> {
  try {
    const targets = await chrome.debugger.getTargets();
    const liveAttached = new Set<number>();
    for (const t of targets) {
      if (t.attached && typeof t.tabId === "number") {
        liveAttached.add(t.tabId);
      }
    }
    attachedTabIds.clear();
    for (const id of liveAttached) {
      attachedTabIds.add(id);
    }
    await persistSession();
  } catch {
    // Ignore if debugger.getTargets fails transiently
  }
  updateBadge();
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(): void {
  clearReconnectTimer();
  if (!settings.enabled || !settings.token) return;
  const delayMs = Math.min(15_000, 1000 * Math.pow(2, Math.min(reconnectAttempt, 4)));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectToRelay();
  }, delayMs);
}

function disconnectRelay(reason?: string): void {
  clearReconnectTimer();
  connecting = false;
  if (ws) {
    const socket = ws;
    ws = null;
    try {
      socket.close(1000, reason ?? "Client disconnect");
    } catch {
      // ignore
    }
  }
  updateBadge();
}

async function connectToRelay(force = false): Promise<void> {
  if (!initialized) {
    await ensureInitialized();
  }
  if (!settings.enabled || !settings.token) {
    lastError = settings.token ? undefined : "Relay token not configured";
    disconnectRelay();
    return;
  }
  if (!force && (isConnected() || connecting)) {
    return;
  }
  if (force) {
    disconnectRelay("Reconnecting");
  }

  clearReconnectTimer();
  connecting = true;
  lastError = undefined;

  const wsUrl = `ws://${settings.host}:${settings.port}/ext?token=${encodeURIComponent(settings.token)}`;

  try {
    const socket = new WebSocket(wsUrl);
    ws = socket;

    socket.addEventListener("open", () => {
      if (ws !== socket) return;
      connecting = false;
      reconnectAttempt = 0;
      lastError = undefined;

      const browserVer = detectBrowserVersion();
      sendMsg({
        type: "hello",
        extensionId: chrome.runtime.id,
        version: PROTOCOL_VERSION,
        userAgent: browserVer.userAgent,
        browserProduct: browserVer.browserProduct,
        authMode: settings.authMode,
        blockedDomains: settings.blockedDomains,
        idleDetachMinutes: settings.idleDetachMinutes,
      });

      void reconcileAttachedTargets().then(() => syncAllTabsToRelay());
      updateBadge();
    });

    socket.addEventListener("message", (event) => {
      if (ws !== socket) return;
      const raw = typeof event.data === "string" ? event.data : "";
      if (!raw) return;
      void handleRelayMessage(raw);
    });

    socket.addEventListener("close", (event) => {
      if (ws === socket) {
        ws = null;
        connecting = false;
        if (event.code === 1006 || event.code >= 4000) {
          lastError = event.reason || `Disconnected (code ${event.code})`;
        }
        updateBadge();
        scheduleReconnect();
      }
    });

    socket.addEventListener("error", () => {
      if (ws === socket) {
        lastError = `Unable to connect to ws://${settings.host}:${settings.port}`;
        updateBadge();
      }
    });
  } catch (err) {
    connecting = false;
    ws = null;
    lastError = err instanceof Error ? err.message : String(err);
    updateBadge();
    scheduleReconnect();
  }
}

async function handleRelayMessage(raw: string): Promise<void> {
  let msg: RelayToExtMessage;
  try {
    msg = JSON.parse(raw) as RelayToExtMessage;
  } catch {
    return;
  }

  if (msg.type === "ping") {
    sendMsg({ type: "pong", ts: msg.ts });
    return;
  }

  if (msg.type === "rpc.request") {
    await handleRpcRequest(msg);
  }
}

function classifyError(err: unknown, fallback: ErrorCode = "CDP_ERROR"): {
  code: ErrorCode;
  message: string;
} {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  if (lower.includes("another debugger is already attached")) {
    return {
      code: "DEBUGGER_CONFLICT",
      message: "Another debugger (e.g. Chrome DevTools) is already attached to this tab. Close DevTools on that tab and retry.",
    };
  }
  if (lower.includes("debugger is not attached") || lower.includes("not attached")) {
    return {
      code: "DEBUGGER_DETACHED",
      message: "Debugger is not attached to this tab.",
    };
  }
  if (
    lower.includes("no tab with given id") ||
    lower.includes("no tab with id") ||
    lower.includes("tab not found")
  ) {
    return {
      code: "TAB_NOT_FOUND",
      message,
    };
  }
  if (lower.includes("cannot access") || lower.includes("cannot attach")) {
    return {
      code: "TAB_RESTRICTED",
      message,
    };
  }
  return { code: fallback, message };
}

async function attachTab(tabId: number): Promise<{ tabId: number; targetInfo: CdpTargetInfo }> {
  const tab = await chrome.tabs.get(tabId);
  const info = chromeTabToTabInfo(tab);
  if (!info) {
    throw Object.assign(new Error(`Tab ${tabId} not found`), { errorCode: "TAB_NOT_FOUND" });
  }
  // Mounting a tab is an authorization decision, so it goes through the same shared policy
  // the Relay uses instead of restating the blocklist/allowlist rules here.
  const authorization = evaluateTabAuthorization(info, settings);
  if (!authorization.ok) {
    throw Object.assign(new Error(authorization.message), { errorCode: authorization.code });
  }

  // Verify live attachment before calling chrome.debugger.attach
  const targets = await chrome.debugger.getTargets();
  const existing = targets.find((t) => t.tabId === tabId && t.attached);
  if (!existing) {
    await chrome.debugger.attach({ tabId }, DEBUGGER_PROTOCOL_VERSION);
  }

  attachedTabIds.add(tabId);
  await persistSession();
  updateBadge();
  await syncSingleTabToRelay(tabId);

  return {
    tabId,
    targetInfo: {
      targetId: `tab-${tabId}`,
      type: "page",
      title: info.title,
      url: info.url,
      attached: true,
      canAccessOpener: false,
    },
  };
}

async function detachTab(tabId: number): Promise<boolean> {
  let detached = false;
  try {
    await chrome.debugger.detach({ tabId });
    detached = true;
  } catch {
    // Already detached
  }
  attachedTabIds.delete(tabId);
  await persistSession();
  updateBadge();
  await syncSingleTabToRelay(tabId);
  return detached;
}

async function handleRpcRequest(req: RelayToExtRpcRequest): Promise<void> {
  const params = req.params ?? {};

  try {
    let result: unknown;

    switch (req.method) {
      case "tabs.list": {
        result = await collectAllTabs();
        break;
      }

      case "debugger.attach": {
        const tabId = Number(params.tabId);
        result = await attachTab(tabId);
        break;
      }

      case "debugger.detach": {
        const tabId = Number(params.tabId);
        const detached = await detachTab(tabId);
        result = { detached };
        break;
      }

      case "debugger.sendCommand": {
        const tabId = Number(params.tabId);
        const sessionId = typeof params.sessionId === "string" ? params.sessionId : undefined;
        const method = String(params.method);
        const cmdParams =
          params.params && typeof params.params === "object"
            ? (params.params as Record<string, unknown>)
            : undefined;

        // Authorization is re-checked on every forwarded command: the page may have
        // navigated into the blocklist, or the user may have tightened the policy, since
        // the tab was mounted. Dropping the mount keeps the relay's grant in sync.
        const liveTab = await chrome.tabs.get(tabId);
        const liveInfo = chromeTabToTabInfo(liveTab);
        if (!liveInfo) {
          throw Object.assign(new Error(`Tab ${tabId} not found`), {
            errorCode: "TAB_NOT_FOUND",
          });
        }
        const authorization = evaluateTabAuthorization(liveInfo, settings);
        if (!authorization.ok) {
          await detachTab(tabId);
          throw Object.assign(new Error(authorization.message), {
            errorCode: authorization.code,
          });
        }

        const target: chrome.debugger.DebuggerSession = sessionId
          ? { tabId, sessionId }
          : { tabId };
        try {
          result = (await chrome.debugger.sendCommand(target, method, cmdParams)) ?? {};
        } catch (err) {
          const classified = classifyError(err, "CDP_ERROR");
          if (classified.code === "DEBUGGER_DETACHED") {
            attachedTabIds.delete(tabId);
            await persistSession();
            updateBadge();
            // Chrome can drop a session without firing onDetach (the MV3 worker is suspended
            // at will), so this failure is the only chance to tell the Relay its mount is
            // gone. detachTab() does the same two things for the deliberate path.
            sendMsg({ type: "debugger.detached", tabId, reason: "sendCommand-failed" });
            await syncSingleTabToRelay(tabId);
          }
          throw Object.assign(new Error(classified.message), { errorCode: classified.code });
        }
        break;
      }

      case "tab.create": {
        const url = typeof params.url === "string" ? params.url : "about:blank";
        const active = Boolean(params.active);
        const created = await chrome.tabs.create({ url, active });
        const info = chromeTabToTabInfo(created);
        if (!info) {
          throw new Error("Failed to create Chrome tab");
        }
        // manual-allowlist authorizes user actions only: a relay-created tab must be
        // explicitly allowed in the popup or the context menu, never by the relay itself.
        result = info;
        break;
      }

      case "tab.activate": {
        const tabId = Number(params.tabId);
        const updated = await chrome.tabs.update(tabId, { active: true });
        if (updated?.windowId !== undefined) {
          try {
            await chrome.windows.update(updated.windowId, { focused: true });
          } catch {
            // Focus hint is best-effort
          }
        }
        const info = updated ? chromeTabToTabInfo(updated) : null;
        result = info;
        break;
      }

      case "tab.close": {
        const tabId = Number(params.tabId);
        await chrome.tabs.remove(tabId);
        attachedTabIds.delete(tabId);
        allowedTabIds.delete(tabId);
        await persistSession();
        updateBadge();
        result = { closed: true };
        break;
      }

      default:
        throw new Error(`Unknown RPC method: ${String(req.method)}`);
    }

    sendMsg({ type: "rpc.response", id: req.id, ok: true, result });
  } catch (err) {
    const customCode = (err as { errorCode?: ErrorCode })?.errorCode;
    const classified = customCode
      ? { code: customCode, message: err instanceof Error ? err.message : String(err) }
      : classifyError(err);
    sendMsg({
      type: "rpc.response",
      id: req.id,
      ok: false,
      errorCode: classified.code,
      errorMessage: classified.message,
    });
  }
}

// Chrome debugger events -> Relay
chrome.debugger.onEvent.addListener((source, method, params) => {
  if (typeof source.tabId !== "number") return;
  sendMsg({
    type: "debugger.event",
    tabId: source.tabId,
    sessionId: source.sessionId,
    method,
    params: (params as Record<string, unknown> | undefined) ?? {},
  });
});

chrome.debugger.onDetach.addListener((source, reason) => {
  if (typeof source.tabId !== "number") return;
  attachedTabIds.delete(source.tabId);
  void persistSession();
  updateBadge();
  sendMsg({
    type: "debugger.detached",
    tabId: source.tabId,
    reason: String(reason),
  });
});

// Chrome tab lifecycle events -> live sync to Relay + event-driven SW reconnect
chrome.tabs.onCreated.addListener((tab) => {
  nudgeReconnectFromEvent();
  const info = chromeTabToTabInfo(tab);
  if (info) sendMsg({ type: "tab.updated", tab: info });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (
    changeInfo.title !== undefined ||
    changeInfo.url !== undefined ||
    changeInfo.status !== undefined ||
    changeInfo.pinned !== undefined ||
    changeInfo.favIconUrl !== undefined
  ) {
    nudgeReconnectFromEvent();
    const info = chromeTabToTabInfo(tab);
    if (info) {
      sendMsg({ type: "tab.updated", tab: info });
    } else {
      void syncSingleTabToRelay(tabId);
    }
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  const changed = attachedTabIds.delete(tabId) || allowedTabIds.delete(tabId);
  if (changed) {
    void persistSession();
    updateBadge();
  }
  sendMsg({ type: "tab.removed", tabId });
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  nudgeReconnectFromEvent();
  sendMsg({
    type: "tab.activated",
    tabId: activeInfo.tabId,
    windowId: activeInfo.windowId,
  });
});

function setupContextMenus(): void {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_TOGGLE_ALLOW,
      title: "Pi Browser: 允许 / 撤销此标签页白名单",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: MENU_DETACH_TAB,
      title: "Pi Browser: 断开此标签页调试挂载",
      contexts: ["page"],
    });
  });
}

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    const tabId = tab?.id;
    if (typeof tabId !== "number" || tabId < 0) return;
    void (async () => {
      await ensureInitialized();
      if (info.menuItemId === MENU_TOGGLE_ALLOW) {
        if (allowedTabIds.has(tabId)) {
          allowedTabIds.delete(tabId);
          if (settings.authMode === "manual-allowlist" && attachedTabIds.has(tabId)) {
            await detachTab(tabId);
          }
        } else {
          allowedTabIds.add(tabId);
        }
        await persistSession();
        await syncSingleTabToRelay(tabId);
      } else if (info.menuItemId === MENU_DETACH_TAB) {
        await detachTab(tabId);
      }
    })();
  });
}

// Keepalive alarm for MV3 service worker resilience
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    void ensureInitialized().then(() => {
      if (settings.enabled && settings.token && !isConnected() && !connecting) {
        void connectToRelay();
      }
    });
  }
});

// Popup message interface
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  void (async () => {
    await ensureInitialized();
    const type = message?.type as string | undefined;

    if (type === "popup.getState") {
      await reconcileAttachedTargets();
      const tabs = await collectAllTabs();
      sendResponse({
        ok: true,
        connected: isConnected(),
        connecting,
        lastError,
        extensionId: chrome.runtime.id,
        settings,
        tabs,
      });
      return;
    }

    if (type === "popup.saveSettings") {
      const next = message.settings as ExtensionSettings;
      const connectionChanged =
        next.host !== settings.host ||
        next.port !== settings.port ||
        next.token !== settings.token ||
        next.enabled !== settings.enabled;
      settings = { ...settings, ...next };
      await saveSettings(settings);

      if (connectionChanged) {
        reconnectAttempt = 0;
        if (settings.enabled && settings.token) {
          await connectToRelay(true);
        } else {
          disconnectRelay("Disabled by user");
        }
      } else if (isConnected()) {
        sendMsg({
          type: "settings.updated",
          authMode: settings.authMode,
          blockedDomains: settings.blockedDomains,
          idleDetachMinutes: settings.idleDetachMinutes,
        });
        await syncAllTabsToRelay();
      }
      updateBadge();
      sendResponse({ ok: true });
      return;
    }

    if (type === "popup.reconnect") {
      reconnectAttempt = 0;
      await connectToRelay(true);
      sendResponse({ ok: true });
      return;
    }

    if (type === "popup.toggleAllowTab") {
      const tabId = Number(message.tabId);
      if (allowedTabIds.has(tabId)) {
        allowedTabIds.delete(tabId);
        if (settings.authMode === "manual-allowlist" && attachedTabIds.has(tabId)) {
          await detachTab(tabId);
        }
      } else {
        allowedTabIds.add(tabId);
      }
      await persistSession();
      await syncSingleTabToRelay(tabId);
      sendResponse({ ok: true, allowed: allowedTabIds.has(tabId) });
      return;
    }

    if (type === "popup.detachTab") {
      const tabId = Number(message.tabId);
      await detachTab(tabId);
      sendResponse({ ok: true });
      return;
    }

    if (type === "popup.detachAll") {
      for (const tabId of [...attachedTabIds]) {
        await detachTab(tabId);
      }
      sendResponse({ ok: true });
      return;
    }

    sendResponse({ ok: false, error: `Unknown message: ${String(type)}` });
  })().catch((err) => {
    sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
  });
  return true;
});

async function ensureInitialized(): Promise<void> {
  if (initialized) return;
  initialized = true;
  settings = await loadSettings();
  const sessionState = await loadSessionState();
  for (const id of sessionState.attachedTabIds) attachedTabIds.add(id);
  for (const id of sessionState.allowedTabIds) allowedTabIds.add(id);
  await reconcileAttachedTargets();
  await chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 });
  updateBadge();
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
  void ensureInitialized().then(() => connectToRelay());
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
  void ensureInitialized().then(() => connectToRelay());
});

void ensureInitialized().then(() => connectToRelay());
