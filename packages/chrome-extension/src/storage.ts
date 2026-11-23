import {
  DEFAULT_IDLE_DETACH_MINUTES,
  DEFAULT_RELAY_HOST,
  DEFAULT_RELAY_PORT,
  type AuthMode,
} from "@pi-browser-tabs/protocol";

export interface ExtensionSettings {
  host: string;
  port: number;
  token: string;
  enabled: boolean;
  authMode: AuthMode;
  blockedDomains: string[];
  idleDetachMinutes: number;
}

export interface SessionRuntimeState {
  attachedTabIds: number[];
  allowedTabIds: number[];
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  host: DEFAULT_RELAY_HOST,
  port: DEFAULT_RELAY_PORT,
  token: "",
  enabled: true,
  authMode: "on-demand",
  blockedDomains: [],
  idleDetachMinutes: DEFAULT_IDLE_DETACH_MINUTES,
};

const LOCAL_KEY = "pi_browser_tabs_settings_v1";
const SESSION_KEY = "pi_browser_tabs_session_v1";

export async function loadSettings(): Promise<ExtensionSettings> {
  const data = await chrome.storage.local.get(LOCAL_KEY);
  const raw = (data[LOCAL_KEY] ?? {}) as Partial<ExtensionSettings>;
  return {
    host: typeof raw.host === "string" && raw.host.trim() ? raw.host.trim() : DEFAULT_SETTINGS.host,
    port:
      typeof raw.port === "number" && Number.isInteger(raw.port) && raw.port > 0 && raw.port <= 65535
        ? raw.port
        : DEFAULT_SETTINGS.port,
    token: typeof raw.token === "string" ? raw.token.trim() : DEFAULT_SETTINGS.token,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_SETTINGS.enabled,
    authMode: raw.authMode === "manual-allowlist" ? "manual-allowlist" : "on-demand",
    blockedDomains: Array.isArray(raw.blockedDomains)
      ? raw.blockedDomains.map((d) => String(d).trim()).filter(Boolean)
      : [],
    idleDetachMinutes:
      typeof raw.idleDetachMinutes === "number" && raw.idleDetachMinutes >= 0
        ? raw.idleDetachMinutes
        : DEFAULT_SETTINGS.idleDetachMinutes,
  };
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await chrome.storage.local.set({ [LOCAL_KEY]: settings });
}

export async function loadSessionState(): Promise<SessionRuntimeState> {
  try {
    const data = await chrome.storage.session.get(SESSION_KEY);
    const raw = (data[SESSION_KEY] ?? {}) as Partial<SessionRuntimeState>;
    return {
      attachedTabIds: Array.isArray(raw.attachedTabIds)
        ? raw.attachedTabIds.filter((n): n is number => typeof n === "number")
        : [],
      allowedTabIds: Array.isArray(raw.allowedTabIds)
        ? raw.allowedTabIds.filter((n): n is number => typeof n === "number")
        : [],
    };
  } catch {
    return { attachedTabIds: [], allowedTabIds: [] };
  }
}

export async function saveSessionState(state: SessionRuntimeState): Promise<void> {
  try {
    await chrome.storage.session.set({ [SESSION_KEY]: state });
  } catch {
    // Best-effort in case session storage is unavailable
  }
}
