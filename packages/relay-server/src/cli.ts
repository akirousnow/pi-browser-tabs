#!/usr/bin/env node
import { ensureRelayConfig, getDefaultRelayConfigPath, writeRelayConfig } from "./config.js";
import { createRelayServer } from "./server.js";

function parseArgs(argv: string[]): { port?: number; host?: string; configPath?: string; quiet?: boolean } {
  const result: { port?: number; host?: string; configPath?: string; quiet?: boolean } = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) {
      result.port = Number.parseInt(argv[i + 1]!, 10);
      i += 1;
    } else if (arg === "--host" && argv[i + 1]) {
      result.host = argv[i + 1];
      i += 1;
    } else if (arg === "--config" && argv[i + 1]) {
      result.configPath = argv[i + 1];
      i += 1;
    } else if (arg === "--quiet") {
      result.quiet = true;
    }
  }
  return result;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const configPath = args.configPath ?? getDefaultRelayConfigPath();
  const config = ensureRelayConfig({
    configPath,
    port: args.port,
    host: args.host,
  });

  let closing = false;
  let relayRef: Awaited<ReturnType<typeof createRelayServer>> | null = null;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      await relayRef?.close();
    } finally {
      process.exit(0);
    }
  };

  const relay = await createRelayServer({
    host: config.host,
    port: config.port,
    token: config.token,
    onShutdownRequested: () => {
      void shutdown();
    },
  });
  relayRef = relay;

  writeRelayConfig(
    {
      ...config,
      port: relay.port,
      pid: process.pid,
      updatedAt: Date.now(),
    },
    configPath,
  );

  if (!args.quiet) {
    console.log(
      `[pi-browser-relay] listening on http://${relay.host}:${relay.port} (pid=${process.pid}, config=${configPath})`,
    );
  }

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  console.error("[pi-browser-relay] fatal:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
