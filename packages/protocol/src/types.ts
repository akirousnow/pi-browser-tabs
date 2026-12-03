export const DEFAULT_RELAY_PORT = 19222;
export const DEFAULT_RELAY_HOST = "127.0.0.1";
export const DEFAULT_IDLE_DETACH_MINUTES = 10;
export const DEFAULT_CAP_TOKEN_TTL_MS = 30 * 60 * 1000;
export const PROTOCOL_VERSION = "0.2.0";

export type AuthMode = "on-demand" | "manual-allowlist";

export type ErrorCode =
  | "EXTENSION_DISCONNECTED"
  | "TAB_NOT_FOUND"
  | "TAB_RESTRICTED"
  | "TAB_NOT_ALLOWED"
  | "DEBUGGER_CONFLICT"
  | "DEBUGGER_DETACHED"
  | "CDP_ERROR"
  | "UNAUTHORIZED"
  | "TIMEOUT"
  | "INTERNAL_ERROR";

export interface TabInfo {
  tabId: number;
  windowId: number;
  openerTabId?: number;
  index: number;
  title: string;
  url: string;
  active: boolean;
  pinned: boolean;
  incognito: boolean;
  favIconUrl?: string;
  status?: string;
  attached: boolean;
  allowed: boolean;
  restricted: boolean;
  restrictedReason?: string;
  lastActiveAt?: number;
}

export interface CdpTargetInfo {
  targetId: string;
  type: string;
  title: string;
  url: string;
  attached: boolean;
  canAccessOpener: boolean;
  browserContextId?: string;
}

/**
 * Authorization policy shared by the extension handshake, settings updates, `RelayStatus`
 * and the extension's persisted settings. Declare new policy fields here only.
 */
export interface AuthorizationPolicy {
  authMode: AuthMode;
  blockedDomains: string[];
  idleDetachMinutes: number;
}

export interface RelayStatus extends AuthorizationPolicy {
  version: string;
  host: string;
  port: number;
  pid: number;
  extensionConnected: boolean;
  extensionId?: string;
  tabCount: number;
  attachedTabIds: number[];
}

export interface RelayConfigFile {
  host: string;
  port: number;
  token: string;
  pid?: number;
  updatedAt: number;
}

export type ExtRpcMethod =
  | "tabs.list"
  | "debugger.attach"
  | "debugger.detach"
  | "debugger.sendCommand"
  | "tab.create"
  | "tab.activate"
  | "tab.close";

export interface RelayToExtPing {
  type: "ping";
  ts: number;
}

export interface RelayToExtRpcRequest {
  type: "rpc.request";
  id: string;
  method: ExtRpcMethod;
  params?: Record<string, unknown>;
}

export type RelayToExtMessage = RelayToExtPing | RelayToExtRpcRequest;

export interface ExtToRelayHello extends AuthorizationPolicy {
  type: "hello";
  extensionId: string;
  version: string;
  userAgent?: string;
  browserProduct?: string;
}

export interface ExtToRelayTabsSync {
  type: "tabs.sync";
  tabs: TabInfo[];
}

export interface ExtToRelayTabUpdated {
  type: "tab.updated";
  tab: TabInfo;
}

export interface ExtToRelayTabRemoved {
  type: "tab.removed";
  tabId: number;
}

export interface ExtToRelayTabActivated {
  type: "tab.activated";
  tabId: number;
  windowId: number;
}

export interface ExtToRelayDebuggerEvent {
  type: "debugger.event";
  tabId: number;
  sessionId?: string;
  method: string;
  params?: Record<string, unknown>;
}

export interface ExtToRelayDebuggerDetached {
  type: "debugger.detached";
  tabId: number;
  reason: string;
}

export interface ExtToRelaySettingsUpdated extends AuthorizationPolicy {
  type: "settings.updated";
}

export interface ExtToRelayRpcSuccess {
  type: "rpc.response";
  id: string;
  ok: true;
  result: unknown;
}

export interface ExtToRelayRpcFailure {
  type: "rpc.response";
  id: string;
  ok: false;
  errorCode: ErrorCode;
  errorMessage: string;
}

export interface ExtToRelayPong {
  type: "pong";
  ts: number;
}

export type ExtToRelayMessage =
  | ExtToRelayHello
  | ExtToRelayTabsSync
  | ExtToRelayTabUpdated
  | ExtToRelayTabRemoved
  | ExtToRelayTabActivated
  | ExtToRelayDebuggerEvent
  | ExtToRelayDebuggerDetached
  | ExtToRelaySettingsUpdated
  | ExtToRelayRpcSuccess
  | ExtToRelayRpcFailure
  | ExtToRelayPong;

export type RelayClientEvent =
  | { type: "status"; status: RelayStatus }
  | { type: "tabs"; tabs: TabInfo[] }
  | { type: "tab.removed"; tabId: number }
  | { type: "debugger.detached"; tabId: number; reason: string };

export interface TabMention {
  raw: string;
  kind: "id" | "active";
  tabId?: number;
  label?: string;
  start: number;
  end: number;
}

export interface DollarCompletionMatch {
  prefix: string;
  query: string;
}
