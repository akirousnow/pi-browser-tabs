import { RelayClient, type RelayAttachResponse } from "@browser-bridge/relay-client";
import type { TabInfo } from "@pi-browser-tabs/protocol";
import { openCdpSession, type CdpSession } from "./cdp.js";

export interface RelayStatusView {
  running: boolean;
  host: string;
  port: number;
  protocolVersion?: string;
  extensionConnected: boolean;
  tabCount: number;
  configPath: string;
}

export class GatewayError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

/**
 * Everything the tools need from the outside world. Tools take this interface, never a
 * {@link RelayClient}, so they can be tested without a relay, a socket or a browser.
 */
export interface RelayGateway {
  relayStatus(): Promise<RelayStatusView>;
  listTabs(): Promise<TabInfo[]>;
  attachTab(tabId: number): Promise<RelayAttachResponse>;
  detachTab(tabId: number): Promise<boolean>;
  openCdp(wsUrl: string): Promise<CdpSession>;
  relayAddress(): { host: string; port: number };
}

export function createRelayGateway(client: RelayClient): RelayGateway {
  return {
    async relayStatus(): Promise<RelayStatusView> {
      const running = await client.ensureRelayRunning({ autoUpgrade: true });
      if (running) {
        await client.refreshTabs().catch(() => {});
      }
      const config = client.getConfig();
      const status = client.getStatus();
      return {
        running,
        host: config.host,
        port: config.port,
        protocolVersion: status?.version,
        extensionConnected: status?.extensionConnected ?? false,
        tabCount: client.getTabs().length,
        configPath: client.getConfigPath(),
      };
    },

    async listTabs(): Promise<TabInfo[]> {
      const running = await client.ensureRelayRunning({ autoUpgrade: true });
      if (!running) {
        throw new GatewayError(
          "RELAY_UNREACHABLE",
          "The local browser relay is not running and could not be started.",
        );
      }
      const { tabs } = await client.refreshTabs();
      return tabs;
    },

    attachTab(tabId: number): Promise<RelayAttachResponse> {
      return client.attachTab(tabId);
    },

    async detachTab(tabId: number): Promise<boolean> {
      return client.detachTab(tabId).catch(() => false);
    },

    openCdp(wsUrl: string): Promise<CdpSession> {
      return openCdpSession(wsUrl);
    },

    relayAddress(): { host: string; port: number } {
      const config = client.getConfig();
      return { host: config.host, port: config.port };
    },
  };
}
