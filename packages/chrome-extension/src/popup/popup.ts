import type { AuthMode, TabInfo } from "@pi-browser-tabs/protocol";
import type { ExtensionSettings } from "../storage.js";

interface PopupStateResponse {
  ok: boolean;
  connected: boolean;
  connecting: boolean;
  lastError?: string;
  extensionId: string;
  settings: ExtensionSettings;
  tabs: TabInfo[];
}

const statusDot = document.getElementById("statusDot") as HTMLSpanElement;
const statusText = document.getElementById("statusText") as HTMLDivElement;
const errorBanner = document.getElementById("errorBanner") as HTMLDivElement;
const portInput = document.getElementById("portInput") as HTMLInputElement;
const idleInput = document.getElementById("idleInput") as HTMLInputElement;
const tokenInput = document.getElementById("tokenInput") as HTMLInputElement;
const pasteConnectBtn = document.getElementById("pasteConnectBtn") as HTMLButtonElement;
const toggleTokenBtn = document.getElementById("toggleTokenBtn") as HTMLButtonElement;
const authModeSelect = document.getElementById("authModeSelect") as HTMLSelectElement;
const blockedInput = document.getElementById("blockedInput") as HTMLTextAreaElement;
const enabledCheckbox = document.getElementById("enabledCheckbox") as HTMLInputElement;
const saveBtn = document.getElementById("saveBtn") as HTMLButtonElement;
const reconnectBtn = document.getElementById("reconnectBtn") as HTMLButtonElement;
const detachAllBtn = document.getElementById("detachAllBtn") as HTMLButtonElement;
const tabCount = document.getElementById("tabCount") as HTMLSpanElement;
const tabsList = document.getElementById("tabsList") as HTMLDivElement;

let currentSettings: ExtensionSettings | null = null;

function showBanner(text: string | undefined, kind: "error" | "success" = "error"): void {
  if (!text) {
    errorBanner.classList.add("hidden");
    errorBanner.textContent = "";
    return;
  }
  errorBanner.textContent = text;
  errorBanner.classList.remove("hidden");
  errorBanner.classList.toggle("success", kind === "success");
}

function renderTabs(tabs: TabInfo[], authMode: AuthMode): void {
  tabCount.textContent = String(tabs.length);
  const attachedCount = tabs.filter((t) => t.attached).length;
  detachAllBtn.classList.toggle("hidden", attachedCount === 0);

  tabsList.innerHTML = "";
  if (tabs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "暂无可显示标签页";
    tabsList.appendChild(empty);
    return;
  }

  // Sort: attached first, then active, then index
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
    title.textContent = `[#${tab.tabId}] ${tab.active ? "★ " : ""}${tab.title || "(无标题)"}`;

    const url = document.createElement("div");
    url.className = "tab-url";
    url.textContent = tab.url || "";

    meta.append(title, url);

    const controls = document.createElement("div");
    controls.className = "tab-controls";

    if (tab.restricted) {
      const pill = document.createElement("span");
      pill.className = "pill pill-restricted";
      pill.textContent = "受限";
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
        span.textContent = "允许";
        allowLabel.append(cb, span);
        controls.appendChild(allowLabel);
      }

      if (tab.attached) {
        const pill = document.createElement("span");
        pill.className = "pill pill-attached";
        pill.textContent = "已挂载";
        controls.appendChild(pill);

        const detachBtn = document.createElement("button");
        detachBtn.className = "btn btn-danger";
        detachBtn.type = "button";
        detachBtn.textContent = "断开";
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

async function refreshState(populateInputs = false): Promise<void> {
  const res = (await chrome.runtime.sendMessage({ type: "popup.getState" })) as PopupStateResponse;
  if (!res?.ok) {
    showBanner("无法获取扩展状态");
    return;
  }

  currentSettings = res.settings;

  statusDot.className = "dot";
  if (res.connected) {
    statusDot.classList.add("connected");
    statusText.textContent = `已连接 127.0.0.1:${res.settings.port}`;
    showBanner(undefined);
  } else if (res.connecting) {
    statusDot.classList.add("connecting");
    statusText.textContent = `正在连接 127.0.0.1:${res.settings.port}...`;
  } else {
    statusDot.classList.add("error");
    statusText.textContent = res.settings.token ? "未连接本地 Relay" : "待配置 Token";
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
  toggleTokenBtn.textContent = showing ? "显示" : "隐藏";
});

async function saveAndConnect(): Promise<void> {
  const port = Number.parseInt(portInput.value, 10);
  const idleDetachMinutes = Number.parseInt(idleInput.value, 10);
  const nextSettings: ExtensionSettings = {
    host: currentSettings?.host ?? "127.0.0.1",
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 19222,
    token: tokenInput.value.trim(),
    enabled: enabledCheckbox.checked,
    authMode: authModeSelect.value === "manual-allowlist" ? "manual-allowlist" : "on-demand",
    blockedDomains: blockedInput.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
    idleDetachMinutes: Number.isInteger(idleDetachMinutes) && idleDetachMinutes >= 0 ? idleDetachMinutes : 10,
  };

  await chrome.runtime.sendMessage({ type: "popup.saveSettings", settings: nextSettings });
  showBanner("配置已保存，正在连接...", "success");
  setTimeout(() => void refreshState(false), 350);
}

saveBtn.addEventListener("click", () => void saveAndConnect());

pasteConnectBtn.addEventListener("click", async () => {
  try {
    const raw = (await navigator.clipboard.readText()).trim();
    if (!raw) {
      showBanner("剪贴板为空，请先在 Pi 中运行 /browser token");
      return;
    }
    // Support pasting either raw token or full `/browser token` output text
    const tokenLine = raw.match(/Relay Token:\s*([A-Za-z0-9_-]{16,})/i);
    const portLine = raw.match(/127\.0\.0\.1:(\d{2,5})/);
    const extractedToken = tokenLine?.[1] ?? raw.split(/\s+/)[0] ?? "";
    if (extractedToken.length < 16) {
      showBanner("剪贴板内容不像有效的 Relay Token");
      return;
    }
    tokenInput.value = extractedToken;
    if (portLine?.[1]) {
      portInput.value = portLine[1];
    }
    enabledCheckbox.checked = true;
    await saveAndConnect();
  } catch {
    showBanner("无法读取剪贴板，请手动 Ctrl+V 粘贴到输入框");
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
