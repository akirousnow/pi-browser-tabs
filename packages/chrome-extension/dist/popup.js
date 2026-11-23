// src/popup/popup.ts
var statusDot = document.getElementById("statusDot");
var statusText = document.getElementById("statusText");
var errorBanner = document.getElementById("errorBanner");
var portInput = document.getElementById("portInput");
var idleInput = document.getElementById("idleInput");
var tokenInput = document.getElementById("tokenInput");
var pasteConnectBtn = document.getElementById("pasteConnectBtn");
var toggleTokenBtn = document.getElementById("toggleTokenBtn");
var authModeSelect = document.getElementById("authModeSelect");
var blockedInput = document.getElementById("blockedInput");
var enabledCheckbox = document.getElementById("enabledCheckbox");
var saveBtn = document.getElementById("saveBtn");
var reconnectBtn = document.getElementById("reconnectBtn");
var detachAllBtn = document.getElementById("detachAllBtn");
var tabCount = document.getElementById("tabCount");
var tabsList = document.getElementById("tabsList");
var currentSettings = null;
function showBanner(text, kind = "error") {
  if (!text) {
    errorBanner.classList.add("hidden");
    errorBanner.textContent = "";
    return;
  }
  errorBanner.textContent = text;
  errorBanner.classList.remove("hidden");
  errorBanner.classList.toggle("success", kind === "success");
}
function renderTabs(tabs, authMode) {
  tabCount.textContent = String(tabs.length);
  const attachedCount = tabs.filter((t) => t.attached).length;
  detachAllBtn.classList.toggle("hidden", attachedCount === 0);
  tabsList.innerHTML = "";
  if (tabs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "\u6682\u65E0\u53EF\u663E\u793A\u6807\u7B7E\u9875";
    tabsList.appendChild(empty);
    return;
  }
  const sorted = [...tabs].sort((a, b) => {
    if (a.attached !== b.attached) return a.attached ? -1 : 1;
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (a.restricted !== b.restricted) return a.restricted ? 1 : -1;
    return a.index - b.index;
  });
  for (const tab of sorted) {
    const row = document.createElement("div");
    row.className = `tab-item${tab.attached ? " attached" : ""}`;
    const meta = document.createElement("div");
    meta.className = "tab-meta";
    const title = document.createElement("div");
    title.className = "tab-title";
    title.textContent = `[#${tab.tabId}] ${tab.active ? "\u2605 " : ""}${tab.title || "(\u65E0\u6807\u9898)"}`;
    const url = document.createElement("div");
    url.className = "tab-url";
    url.textContent = tab.url || "";
    meta.append(title, url);
    const controls = document.createElement("div");
    controls.className = "tab-controls";
    if (tab.restricted) {
      const pill = document.createElement("span");
      pill.className = "pill pill-restricted";
      pill.textContent = "\u53D7\u9650";
      pill.title = tab.restrictedReason ?? "Restricted URL";
      controls.appendChild(pill);
    } else {
      if (authMode === "manual-allowlist") {
        const allowLabel = document.createElement("label");
        allowLabel.className = "checkbox";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = tab.allowed;
        cb.addEventListener("change", async () => {
          await chrome.runtime.sendMessage({ type: "popup.toggleAllowTab", tabId: tab.tabId });
          await refreshState();
        });
        const span = document.createElement("span");
        span.textContent = "\u5141\u8BB8";
        allowLabel.append(cb, span);
        controls.appendChild(allowLabel);
      }
      if (tab.attached) {
        const pill = document.createElement("span");
        pill.className = "pill pill-attached";
        pill.textContent = "\u5DF2\u6302\u8F7D";
        controls.appendChild(pill);
        const detachBtn = document.createElement("button");
        detachBtn.className = "btn btn-danger";
        detachBtn.type = "button";
        detachBtn.textContent = "\u65AD\u5F00";
        detachBtn.addEventListener("click", async () => {
          await chrome.runtime.sendMessage({ type: "popup.detachTab", tabId: tab.tabId });
          await refreshState();
        });
        controls.appendChild(detachBtn);
      }
    }
    row.append(meta, controls);
    tabsList.appendChild(row);
  }
}
async function refreshState(populateInputs = false) {
  const res = await chrome.runtime.sendMessage({ type: "popup.getState" });
  if (!res?.ok) {
    showBanner("\u65E0\u6CD5\u83B7\u53D6\u6269\u5C55\u72B6\u6001");
    return;
  }
  currentSettings = res.settings;
  statusDot.className = "dot";
  if (res.connected) {
    statusDot.classList.add("connected");
    statusText.textContent = `\u5DF2\u8FDE\u63A5 127.0.0.1:${res.settings.port}`;
    showBanner(void 0);
  } else if (res.connecting) {
    statusDot.classList.add("connecting");
    statusText.textContent = `\u6B63\u5728\u8FDE\u63A5 127.0.0.1:${res.settings.port}...`;
  } else {
    statusDot.classList.add("error");
    statusText.textContent = res.settings.token ? "\u672A\u8FDE\u63A5\u672C\u5730 Relay" : "\u5F85\u914D\u7F6E Token";
    if (res.lastError) showBanner(res.lastError, "error");
  }
  if (populateInputs) {
    portInput.value = String(res.settings.port);
    idleInput.value = String(res.settings.idleDetachMinutes);
    tokenInput.value = res.settings.token;
    authModeSelect.value = res.settings.authMode;
    blockedInput.value = res.settings.blockedDomains.join("\n");
    enabledCheckbox.checked = res.settings.enabled;
  }
  renderTabs(res.tabs, res.settings.authMode);
}
toggleTokenBtn.addEventListener("click", () => {
  const showing = tokenInput.type === "text";
  tokenInput.type = showing ? "password" : "text";
  toggleTokenBtn.textContent = showing ? "\u663E\u793A" : "\u9690\u85CF";
});
async function saveAndConnect() {
  const port = Number.parseInt(portInput.value, 10);
  const idleDetachMinutes = Number.parseInt(idleInput.value, 10);
  const nextSettings = {
    host: currentSettings?.host ?? "127.0.0.1",
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 19222,
    token: tokenInput.value.trim(),
    enabled: enabledCheckbox.checked,
    authMode: authModeSelect.value === "manual-allowlist" ? "manual-allowlist" : "on-demand",
    blockedDomains: blockedInput.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
    idleDetachMinutes: Number.isInteger(idleDetachMinutes) && idleDetachMinutes >= 0 ? idleDetachMinutes : 10
  };
  await chrome.runtime.sendMessage({ type: "popup.saveSettings", settings: nextSettings });
  showBanner("\u914D\u7F6E\u5DF2\u4FDD\u5B58\uFF0C\u6B63\u5728\u8FDE\u63A5...", "success");
  setTimeout(() => void refreshState(false), 350);
}
saveBtn.addEventListener("click", () => void saveAndConnect());
pasteConnectBtn.addEventListener("click", async () => {
  try {
    const raw = (await navigator.clipboard.readText()).trim();
    if (!raw) {
      showBanner("\u526A\u8D34\u677F\u4E3A\u7A7A\uFF0C\u8BF7\u5148\u5728 Pi \u4E2D\u8FD0\u884C /browser token");
      return;
    }
    const tokenLine = raw.match(/Relay Token:\s*([A-Za-z0-9_-]{16,})/i);
    const portLine = raw.match(/127\.0\.0\.1:(\d{2,5})/);
    const extractedToken = tokenLine?.[1] ?? raw.split(/\s+/)[0] ?? "";
    if (extractedToken.length < 16) {
      showBanner("\u526A\u8D34\u677F\u5185\u5BB9\u4E0D\u50CF\u6709\u6548\u7684 Relay Token");
      return;
    }
    tokenInput.value = extractedToken;
    if (portLine?.[1]) {
      portInput.value = portLine[1];
    }
    enabledCheckbox.checked = true;
    await saveAndConnect();
  } catch {
    showBanner("\u65E0\u6CD5\u8BFB\u53D6\u526A\u8D34\u677F\uFF0C\u8BF7\u624B\u52A8 Ctrl+V \u7C98\u8D34\u5230\u8F93\u5165\u6846");
  }
});
reconnectBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "popup.reconnect" });
  setTimeout(() => void refreshState(false), 350);
});
detachAllBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "popup.detachAll" });
  await refreshState(false);
});
void refreshState(true);
//# sourceMappingURL=popup.js.map
