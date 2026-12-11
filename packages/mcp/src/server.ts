import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RelayGateway } from "./gateway.js";
import {
  toolListTabs,
  toolReadTabText,
  toolRelayStatus,
  toolResolveTab,
  toolScreenshot,
  type ToolResult,
} from "./tools.js";

const tabRef = z
  .union([z.number().int().positive(), z.string().min(1)])
  .describe('Tab id ("142"), a Pi-style reference ("$tab:142(example.com)") or "active".');

function asResult(result: ToolResult) {
  return { content: result.content, isError: result.isError };
}

export function createMcpServer(gateway: RelayGateway, options?: { version?: string }): McpServer {
  const server = new McpServer({
    name: "my-browser",
    version: options?.version ?? "0.1.0",
  });

  server.registerTool(
    "my_browser_relay_status",
    {
      title: "Browser relay status",
      description:
        "Report whether the local browser relay is running, which protocol version it speaks, whether the Chrome extension is connected, and how many tabs it sees.",
      inputSchema: {},
    },
    async () => asResult(await toolRelayStatus(gateway)),
  );

  server.registerTool(
    "my_browser_list_tabs",
    {
      title: "List browser tabs",
      description:
        "List the Chrome tabs the relay knows about, with title, url, host, whether the tab is currently mounted, and whether policy restricts it.",
      inputSchema: {
        filter: z.string().min(1).optional().describe("Case-insensitive substring of title, url or host."),
        mountedOnly: z.boolean().optional().describe("Only tabs that already have an active debugger mount."),
        limit: z.number().int().positive().max(200).optional().describe("Maximum tabs to return (default 50)."),
      },
    },
    async (args) => asResult(await toolListTabs(gateway, args)),
  );

  server.registerTool(
    "my_browser_resolve_tab",
    {
      title: "Resolve a tab to a scoped CDP endpoint",
      description:
        "Authorize one tab and return its per-tab capability token, scoped CDP url and a ready-to-run agent-browser command prefix. Use this to hand a specific tab to agent-browser for automation; the grant covers that tab only.",
      inputSchema: { tab: tabRef },
    },
    async (args) => asResult(await toolResolveTab(gateway, args)),
  );

  server.registerTool(
    "my_browser_read_tab_text",
    {
      title: "Read a tab as text",
      description:
        "Read the visible text of a tab (or of one CSS selector inside it) through its scoped CDP endpoint. Returns plain text or a Markdown document with the page title and url.",
      inputSchema: {
        tab: tabRef,
        selector: z.string().min(1).optional().describe("CSS selector to read instead of document.body."),
        format: z.enum(["text", "markdown"]).optional().describe("Return shape (default text)."),
        maxChars: z.number().int().positive().max(200_000).optional().describe("Truncate after this many characters (default 20000)."),
      },
    },
    async (args) => asResult(await toolReadTabText(gateway, args)),
  );

  server.registerTool(
    "my_browser_screenshot",
    {
      title: "Screenshot a tab",
      description:
        "Capture a screenshot of one authorized tab. Returns an image plus its metadata; a PNG over the inline budget is recaptured as JPEG so it does not flood the context window.",
      inputSchema: {
        tab: tabRef,
        fullPage: z.boolean().optional().describe("Capture beyond the viewport (default false)."),
        format: z.enum(["png", "jpeg"]).optional().describe("Image format (default png)."),
        quality: z.number().int().min(1).max(100).optional().describe("JPEG quality (default 70)."),
      },
    },
    async (args) => asResult(await toolScreenshot(gateway, args)),
  );

  return server;
}
