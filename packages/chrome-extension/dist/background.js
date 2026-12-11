// ../protocol/dist/types.js
var DEFAULT_RELAY_PORT = 19222;
var DEFAULT_RELAY_HOST = "127.0.0.1";
var DEFAULT_IDLE_DETACH_MINUTES = 10;
var DEFAULT_CAP_TOKEN_TTL_MS = 30 * 60 * 1e3;
var PROTOCOL_VERSION = "0.2.0";

// ../protocol/dist/authorization.js
function normalizeAuthorizationPolicy(raw) {
  return {
    authMode: raw?.authMode === "manual-allowlist" ? "manual-allowlist" : "on-demand",
    blockedDomains: Array.isArray(raw?.blockedDomains) ? raw.blockedDomains.map((domain) => String(domain).trim()).filter(Boolean) : [],
    idleDetachMinutes: typeof raw?.idleDetachMinutes === "number" && raw.idleDetachMinutes >= 0 ? raw.idleDetachMinutes : DEFAULT_IDLE_DETACH_MINUTES
  };
}
function evaluateTabAuthorization(tab, policy) {
  if (tab.restricted) {
    return {
      ok: false,
      code: "TAB_RESTRICTED",
      message: `Chrome tab ${tab.tabId} is restricted: ${tab.restrictedReason ?? tab.url}`
    };
  }
  if (policy.authMode === "manual-allowlist" && !tab.allowed) {
    return {
      ok: false,
      code: "TAB_NOT_ALLOWED",
      message: `Chrome tab ${tab.tabId} is not allowed in manual-allowlist mode; allow it in the Chrome extension popup first`
    };
  }
  return { ok: true };
}

// ../protocol/dist/token-parser.js
var RESTRICTED_SCHEMES = [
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
  "chrome-untrusted:"
];
var BUILTIN_RESTRICTED_HOSTS = /* @__PURE__ */ new Set([
  "chromewebstore.google.com"
]);
function isUrlRestricted(url, blockedDomains = []) {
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
  let parsed;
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
    if (!domain)
      continue;
    if (hostname === domain || hostname.endsWith(`.${domain}`)) {
      return { restricted: true, reason: `Blocked by domain rule: ${domain}` };
    }
  }
  return { restricted: false };
}

// src/storage.ts
var DEFAULT_SETTINGS = {
  host: DEFAULT_RELAY_HOST,
  port: DEFAULT_RELAY_PORT,
  token: "",
  enabled: true,
  authMode: "on-demand",
  blockedDomains: [],
  idleDetachMinutes: DEFAULT_IDLE_DETACH_MINUTES
};
var LOCAL_KEY = "pi_browser_tabs_settings_v1";
var SESSION_KEY = "pi_browser_tabs_session_v1";
async function loadSettings() {
  const data = await chrome.storage.local.get(LOCAL_KEY);
  const raw = data[LOCAL_KEY] ?? {};
  return {
    host: typeof raw.host === "string" && raw.host.trim() ? raw.host.trim() : DEFAULT_SETTINGS.host,
    port: typeof raw.port === "number" && Number.isInteger(raw.port) && raw.port > 0 && raw.port <= 65535 ? raw.port : DEFAULT_SETTINGS.port,
    token: typeof raw.token === "string" ? raw.token.trim() : DEFAULT_SETTINGS.token,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_SETTINGS.enabled,
    ...normalizeAuthorizationPolicy(raw)
  };
}
async function saveSettings(settings2) {
  await chrome.storage.local.set({ [LOCAL_KEY]: settings2 });
}
async function loadSessionState() {
  try {
    const data = await chrome.storage.session.get(SESSION_KEY);
    const raw = data[SESSION_KEY] ?? {};
    return {
      attachedTabIds: Array.isArray(raw.attachedTabIds) ? raw.attachedTabIds.filter((n) => typeof n === "number") : [],
      allowedTabIds: Array.isArray(raw.allowedTabIds) ? raw.allowedTabIds.filter((n) => typeof n === "number") : []
    };
  } catch {
    return { attachedTabIds: [], allowedTabIds: [] };
  }
}
async function saveSessionState(state) {
  try {
    await chrome.storage.session.set({ [SESSION_KEY]: state });
  } catch {
  }
}

// src/background.ts
var KEEPALIVE_ALARM = "pi-browser-tabs-keepalive";
var DEBUGGER_PROTOCOL_VERSION = "1.3";
var MENU_TOGGLE_ALLOW = "pi-browser-toggle-allow";
var MENU_DETACH_TAB = "pi-browser-detach-tab";
var EVENT_NUDGE_COOLDOWN_MS = 3e3;
var settings = { ...DEFAULT_SETTINGS };
var attachedTabIds = /* @__PURE__ */ new Set();
var allowedTabIds = /* @__PURE__ */ new Set();
var ws = null;
var connecting = false;
var lastError;
var reconnectAttempt = 0;
var reconnectTimer = null;
var lastEventNudgeAt = 0;
var initialized = false;
function detectBrowserVersion() {
  const ua = typeof navigator !== "undefined" && navigator.userAgent ? navigator.userAgent : "";
  const match = ua.match(/Chrome\/([\d.]+)/);
  const browserProduct = match?.[1] ? `Chrome/${match[1]}` : "Chrome/158.0.0.0";
  return {
    userAgent: ua || `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ${browserProduct} Safari/537.36`,
    browserProduct
  };
}
function nudgeReconnectFromEvent() {
  if (!settings.enabled || !settings.token || isConnected() || connecting) return;
  const now = Date.now();
  if (now - lastEventNudgeAt < EVENT_NUDGE_COOLDOWN_MS) return;
  lastEventNudgeAt = now;
  reconnectAttempt = 0;
  void connectToRelay();
}
function isConnected() {
  return ws !== null && ws.readyState === WebSocket.OPEN;
}
function sendMsg(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}
async function persistSession() {
  await saveSessionState({
    attachedTabIds: [...attachedTabIds],
    allowedTabIds: [...allowedTabIds]
  });
}
function updateBadge() {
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
function chromeTabToTabInfo(tab) {
  if (typeof tab.id !== "number" || tab.id < 0) return null;
  const url = tab.url ?? tab.pendingUrl ?? "";
  const restriction = isUrlRestricted(url, settings.blockedDomains);
  return {
    tabId: tab.id,
    windowId: tab.windowId ?? 0,
    openerTabId: typeof tab.openerTabId === "number" ? tab.openerTabId : void 0,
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
    restrictedReason: restriction.reason
  };
}
async function collectAllTabs() {
  const rawTabs = await chrome.tabs.query({});
  const result = [];
  for (const tab of rawTabs) {
    const info = chromeTabToTabInfo(tab);
    if (info) result.push(info);
  }
  return result;
}
async function syncAllTabsToRelay() {
  if (!isConnected()) return;
  const tabs = await collectAllTabs();
  sendMsg({ type: "tabs.sync", tabs });
}
async function syncSingleTabToRelay(tabId) {
  if (!isConnected()) return;
  try {
    const tab = await chrome.tabs.get(tabId);
    const info = chromeTabToTabInfo(tab);
    if (info) {
      sendMsg({ type: "tab.updated", tab: info });
    }
  } catch {
  }
}
async function reconcileAttachedTargets() {
  try {
    const targets = await chrome.debugger.getTargets();
    const liveAttached = /* @__PURE__ */ new Set();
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
  }
  updateBadge();
}
function clearReconnectTimer() {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}
function scheduleReconnect() {
  clearReconnectTimer();
  if (!settings.enabled || !settings.token) return;
  const delayMs = Math.min(15e3, 1e3 * Math.pow(2, Math.min(reconnectAttempt, 4)));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectToRelay();
  }, delayMs);
}
function disconnectRelay(reason) {
  clearReconnectTimer();
  connecting = false;
  if (ws) {
    const socket = ws;
    ws = null;
    try {
      socket.close(1e3, reason ?? "Client disconnect");
    } catch {
    }
  }
  updateBadge();
}
async function connectToRelay(force = false) {
  if (!initialized) {
    await ensureInitialized();
  }
  if (!settings.enabled || !settings.token) {
    lastError = settings.token ? void 0 : "Relay token not configured";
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
  lastError = void 0;
  const wsUrl = `ws://${settings.host}:${settings.port}/ext?token=${encodeURIComponent(settings.token)}`;
  try {
    const socket = new WebSocket(wsUrl);
    ws = socket;
    socket.addEventListener("open", () => {
      if (ws !== socket) return;
      connecting = false;
      reconnectAttempt = 0;
      lastError = void 0;
      const browserVer = detectBrowserVersion();
      sendMsg({
        type: "hello",
        extensionId: chrome.runtime.id,
        version: PROTOCOL_VERSION,
        userAgent: browserVer.userAgent,
        browserProduct: browserVer.browserProduct,
        authMode: settings.authMode,
        blockedDomains: settings.blockedDomains,
        idleDetachMinutes: settings.idleDetachMinutes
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
        if (event.code === 1006 || event.code >= 4e3) {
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
async function handleRelayMessage(raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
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
function classifyError(err, fallback = "CDP_ERROR") {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  if (lower.includes("another debugger is already attached")) {
    return {
      code: "DEBUGGER_CONFLICT",
      message: "Another debugger (e.g. Chrome DevTools) is already attached to this tab. Close DevTools on that tab and retry."
    };
  }
  if (lower.includes("debugger is not attached") || lower.includes("not attached")) {
    return {
      code: "DEBUGGER_DETACHED",
      message: "Debugger is not attached to this tab."
    };
  }
  if (lower.includes("no tab with given id") || lower.includes("no tab with id") || lower.includes("tab not found")) {
    return {
      code: "TAB_NOT_FOUND",
      message
    };
  }
  if (lower.includes("cannot access") || lower.includes("cannot attach")) {
    return {
      code: "TAB_RESTRICTED",
      message
    };
  }
  return { code: fallback, message };
}
async function attachTab(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const info = chromeTabToTabInfo(tab);
  if (!info) {
    throw Object.assign(new Error(`Tab ${tabId} not found`), { errorCode: "TAB_NOT_FOUND" });
  }
  const authorization = evaluateTabAuthorization(info, settings);
  if (!authorization.ok) {
    throw Object.assign(new Error(authorization.message), { errorCode: authorization.code });
  }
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
      canAccessOpener: false
    }
  };
}
async function detachTab(tabId) {
  let detached = false;
  try {
    await chrome.debugger.detach({ tabId });
    detached = true;
  } catch {
  }
  attachedTabIds.delete(tabId);
  await persistSession();
  updateBadge();
  await syncSingleTabToRelay(tabId);
  return detached;
}
async function handleRpcRequest(req) {
  const params = req.params ?? {};
  try {
    let result;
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
        const sessionId = typeof params.sessionId === "string" ? params.sessionId : void 0;
        const method = String(params.method);
        const cmdParams = params.params && typeof params.params === "object" ? params.params : void 0;
        const liveTab = await chrome.tabs.get(tabId);
        const liveInfo = chromeTabToTabInfo(liveTab);
        if (!liveInfo) {
          throw Object.assign(new Error(`Tab ${tabId} not found`), {
            errorCode: "TAB_NOT_FOUND"
          });
        }
        const authorization = evaluateTabAuthorization(liveInfo, settings);
        if (!authorization.ok) {
          await detachTab(tabId);
          throw Object.assign(new Error(authorization.message), {
            errorCode: authorization.code
          });
        }
        const target = sessionId ? { tabId, sessionId } : { tabId };
        try {
          result = await chrome.debugger.sendCommand(target, method, cmdParams) ?? {};
        } catch (err) {
          const classified = classifyError(err, "CDP_ERROR");
          if (classified.code === "DEBUGGER_DETACHED") {
            attachedTabIds.delete(tabId);
            await persistSession();
            updateBadge();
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
        result = info;
        break;
      }
      case "tab.activate": {
        const tabId = Number(params.tabId);
        const updated = await chrome.tabs.update(tabId, { active: true });
        if (updated?.windowId !== void 0) {
          try {
            await chrome.windows.update(updated.windowId, { focused: true });
          } catch {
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
    const customCode = err?.errorCode;
    const classified = customCode ? { code: customCode, message: err instanceof Error ? err.message : String(err) } : classifyError(err);
    sendMsg({
      type: "rpc.response",
      id: req.id,
      ok: false,
      errorCode: classified.code,
      errorMessage: classified.message
    });
  }
}
chrome.debugger.onEvent.addListener((source, method, params) => {
  if (typeof source.tabId !== "number") return;
  sendMsg({
    type: "debugger.event",
    tabId: source.tabId,
    sessionId: source.sessionId,
    method,
    params: params ?? {}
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
    reason: String(reason)
  });
});
chrome.tabs.onCreated.addListener((tab) => {
  nudgeReconnectFromEvent();
  const info = chromeTabToTabInfo(tab);
  if (info) sendMsg({ type: "tab.updated", tab: info });
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.title !== void 0 || changeInfo.url !== void 0 || changeInfo.status !== void 0 || changeInfo.pinned !== void 0 || changeInfo.favIconUrl !== void 0) {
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
    windowId: activeInfo.windowId
  });
});
function setupContextMenus() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_TOGGLE_ALLOW,
      title: "Pi Browser: \u5141\u8BB8 / \u64A4\u9500\u6B64\u6807\u7B7E\u9875\u767D\u540D\u5355",
      contexts: ["page"]
    });
    chrome.contextMenus.create({
      id: MENU_DETACH_TAB,
      title: "Pi Browser: \u65AD\u5F00\u6B64\u6807\u7B7E\u9875\u8C03\u8BD5\u6302\u8F7D",
      contexts: ["page"]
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
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    void ensureInitialized().then(() => {
      if (settings.enabled && settings.token && !isConnected() && !connecting) {
        void connectToRelay();
      }
    });
  }
});
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  void (async () => {
    await ensureInitialized();
    const type = message?.type;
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
        tabs
      });
      return;
    }
    if (type === "popup.saveSettings") {
      const next = message.settings;
      const connectionChanged = next.host !== settings.host || next.port !== settings.port || next.token !== settings.token || next.enabled !== settings.enabled;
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
          idleDetachMinutes: settings.idleDetachMinutes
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
async function ensureInitialized() {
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
//# sourceMappingURL=background.js.map
