#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { RelayClient } from "@browser-bridge/relay-client";
import { createRelayGateway } from "./gateway.js";
import { createMcpServer } from "./server.js";

const VERSION = "0.1.0";

/** stdout carries JSON-RPC; every diagnostic has to go to stderr or it corrupts the stream. */
const log = (...parts: unknown[]): void => {
  console.error("[my-browser-mcp]", ...parts);
};

const here = path.dirname(fileURLToPath(import.meta.url));
const bundledRelayCli = path.join(here, "relay-cli.mjs");
const relayClient = new RelayClient(
  fs.existsSync(bundledRelayCli) ? { relayCliPath: bundledRelayCli } : {},
);

const server = createMcpServer(createRelayGateway(relayClient), { version: VERSION });
await server.connect(new StdioServerTransport());
log("ready on stdio");

const shutdown = (): void => {
  // Never POST /api/shutdown from here. The relay daemon is shared with the Pi extension and
  // with every other host that runs its own MCP process; a host going away may only drop its
  // own client, never take the daemon down.
  relayClient.dispose();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
