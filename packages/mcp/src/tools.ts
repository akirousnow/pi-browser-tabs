import { buildAgentBrowserPrefix, type TabInfo } from "@pi-browser-tabs/protocol";
import { CdpError, type CdpSession } from "./cdp.js";
import { GatewayError, type RelayGateway } from "./gateway.js";
import { parseTabRef, TabRefError } from "./tab-ref.js";

export type ToolContent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

export interface ToolResult {
  content: ToolContent[];
  isError?: boolean;
}

const DEFAULT_LIST_LIMIT = 50;
const DEFAULT_MAX_TEXT_CHARS = 20_000;
const MAX_INLINE_IMAGE_BYTES = 1_500_000;
const DOWNGRADE_QUALITY = 70;

function ok(payload: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
}

function fail(code: string, message: string): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: code, message }, null, 2) }],
    isError: true,
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

interface TabSummary {
  tabId: number;
  title: string;
  url: string;
  host: string;
  windowId: number;
  active: boolean;
  mounted: boolean;
  restricted: boolean;
}

function summarize(tab: TabInfo): TabSummary {
  return {
    tabId: tab.tabId,
    title: tab.title,
    url: tab.url,
    host: hostOf(tab.url),
    windowId: tab.windowId,
    active: tab.active,
    mounted: tab.attached,
    restricted: tab.restricted,
  };
}

interface ResolvedGrant {
  tab: TabInfo;
  capToken: string;
  cdpUrl: string;
  expiresAt: number;
}

/**
 * Turn a tab reference into an authorized grant.
 *
 * Every read goes through `attach`, so a tab the user has not allowed (or that the policy
 * blocks) fails here instead of silently working. Nothing in this path ever widens the scope.
 */
async function resolveGrant(
  gateway: RelayGateway,
  ref: number | string,
): Promise<ResolvedGrant | ToolResult> {
  let parsed;
  try {
    parsed = parseTabRef(ref);
  } catch (err) {
    if (err instanceof TabRefError) return fail("INVALID_TAB_REF", err.message);
    throw err;
  }

  let tabs: TabInfo[];
  try {
    tabs = await gateway.listTabs();
  } catch (err) {
    if (err instanceof GatewayError) return fail(err.code, err.message);
    throw err;
  }

  let target: TabInfo | undefined;
  if (parsed.kind === "active") {
    target = tabs
      .filter((tab) => tab.active && !tab.restricted)
      .sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0))[0];
    if (!target) return fail("TAB_NOT_FOUND", "No active tab is available to resolve.");
  } else {
    target = tabs.find((tab) => tab.tabId === parsed.tabId);
    if (!target) {
      return fail("TAB_NOT_FOUND", `Tab ${parsed.tabId} is not visible to the relay.`);
    }
  }

  const attach = await gateway.attachTab(target.tabId);
  if (!attach.ok) {
    return fail(attach.errorCode, attach.error);
  }

  return {
    tab: attach.tab ?? target,
    capToken: attach.cdpToken,
    cdpUrl: attach.cdpUrl,
    expiresAt: attach.cdpTokenExpiresAt,
  };
}

function isToolResult(value: unknown): value is ToolResult {
  return typeof value === "object" && value !== null && "content" in value;
}

async function withCdp<T>(
  gateway: RelayGateway,
  cdpUrl: string,
  fn: (session: CdpSession) => Promise<T>,
): Promise<T | ToolResult> {
  let session: CdpSession;
  try {
    session = await gateway.openCdp(cdpUrl);
  } catch (err) {
    if (err instanceof CdpError) return fail(err.code, err.message);
    throw err;
  }
  try {
    return await fn(session);
  } catch (err) {
    if (err instanceof CdpError) return fail(err.code, err.message);
    throw err;
  } finally {
    session.close();
  }
}

export async function toolRelayStatus(gateway: RelayGateway): Promise<ToolResult> {
  try {
    return ok(await gateway.relayStatus());
  } catch (err) {
    if (err instanceof GatewayError) return fail(err.code, err.message);
    throw err;
  }
}

export async function toolListTabs(
  gateway: RelayGateway,
  args: { filter?: string; mountedOnly?: boolean; limit?: number } = {},
): Promise<ToolResult> {
  let tabs: TabInfo[];
  try {
    tabs = await gateway.listTabs();
  } catch (err) {
    if (err instanceof GatewayError) return fail(err.code, err.message);
    throw err;
  }

  let summaries = tabs.map(summarize);
  if (args.mountedOnly) summaries = summaries.filter((tab) => tab.mounted);
  if (args.filter) {
    const needle = args.filter.trim().toLowerCase();
    summaries = summaries.filter((tab) =>
      [tab.title, tab.url, tab.host].some((value) => value.toLowerCase().includes(needle)),
    );
  }

  const limit = args.limit && args.limit > 0 ? args.limit : DEFAULT_LIST_LIMIT;
  return ok({ total: summaries.length, tabs: summaries.slice(0, limit) });
}

export async function toolResolveTab(
  gateway: RelayGateway,
  args: { tab: number | string },
): Promise<ToolResult> {
  const grant = await resolveGrant(gateway, args.tab);
  if (isToolResult(grant)) return grant;

  const { host, port } = gateway.relayAddress();
  const summary = summarize(grant.tab);
  return ok({
    ...summary,
    capToken: grant.capToken,
    cdpUrl: grant.cdpUrl,
    agentBrowserPrefix: buildAgentBrowserPrefix(host, port, grant.capToken, summary.tabId),
    expiresAt: grant.expiresAt,
    note: "Drive this tab with agent-browser through cdpUrl. The token is scoped to this tab only and expires.",
  });
}

const READ_EXPRESSION = `(() => {
  const selector = __SELECTOR__;
  const element = selector ? document.querySelector(selector) : document.body;
  if (!element) return null;
  const text = "innerText" in element ? element.innerText : element.textContent;
  return { title: document.title, url: location.href, text: text ?? "" };
})()`;

export async function toolReadTabText(
  gateway: RelayGateway,
  args: {
    tab: number | string;
    selector?: string;
    format?: "text" | "markdown";
    maxChars?: number;
  },
): Promise<ToolResult> {
  const grant = await resolveGrant(gateway, args.tab);
  if (isToolResult(grant)) return grant;

  const expression = READ_EXPRESSION.replace(
    "__SELECTOR__",
    JSON.stringify(args.selector ?? ""),
  );

  const read = await withCdp(gateway, grant.cdpUrl, async (session) => {
    const result = await session.send<{ result?: { value?: { title: string; url: string; text: string } | null } }>(
      "Runtime.evaluate",
      { expression, returnByValue: true },
    );
    return result.result?.value ?? null;
  });
  if (isToolResult(read)) return read;
  if (!read) {
    return fail(
      "SELECTOR_NOT_FOUND",
      args.selector ? `No element matched selector "${args.selector}".` : "The page exposed no text.",
    );
  }

  const maxChars = args.maxChars && args.maxChars > 0 ? args.maxChars : DEFAULT_MAX_TEXT_CHARS;
  const truncated = read.text.length > maxChars;
  const text = truncated ? read.text.slice(0, maxChars) : read.text;
  const summary = summarize(grant.tab);

  if (args.format === "markdown") {
    return ok({
      ...summary,
      title: read.title || summary.title,
      url: read.url || summary.url,
      truncated,
      markdown: `# ${read.title || summary.title}\n\n${read.url || summary.url}\n\n${text}`,
    });
  }

  return ok({
    ...summary,
    title: read.title || summary.title,
    url: read.url || summary.url,
    truncated,
    text,
  });
}

export async function toolScreenshot(
  gateway: RelayGateway,
  args: {
    tab: number | string;
    fullPage?: boolean;
    format?: "png" | "jpeg";
    quality?: number;
  },
): Promise<ToolResult> {
  const grant = await resolveGrant(gateway, args.tab);
  if (isToolResult(grant)) return grant;

  const requestedFormat = args.format ?? "png";
  const quality = args.quality && args.quality > 0 ? Math.min(args.quality, 100) : DOWNGRADE_QUALITY;

  const shot = await withCdp(gateway, grant.cdpUrl, async (session) => {
    const capture = (format: "png" | "jpeg", jpegQuality?: number) =>
      session.send<{ data?: string }>("Page.captureScreenshot", {
        format,
        ...(format === "jpeg" ? { quality: jpegQuality ?? DOWNGRADE_QUALITY } : {}),
        captureBeyondViewport: Boolean(args.fullPage),
      });

    let format = requestedFormat;
    let result = await capture(format, quality);
    let data = result.data ?? "";
    let downgraded = false;

    // Keep a screenshot from eating the whole context window: a PNG over the budget is
    // recaptured as JPEG instead of being returned at full size.
    if (format === "png" && data.length * 0.75 > MAX_INLINE_IMAGE_BYTES) {
      format = "jpeg";
      result = await capture("jpeg", quality);
      data = result.data ?? "";
      downgraded = true;
    }

    return { data, format, downgraded };
  });
  if (isToolResult(shot)) return shot;
  if (!shot.data) return fail("SCREENSHOT_FAILED", "Chrome returned an empty screenshot.");

  const summary = summarize(grant.tab);
  return {
    content: [
      { type: "image", data: shot.data, mimeType: shot.format === "png" ? "image/png" : "image/jpeg" },
      {
        type: "text",
        text: JSON.stringify(
          {
            ...summary,
            format: shot.format,
            downgradedToJpeg: shot.downgraded,
            bytes: Math.round(shot.data.length * 0.75),
          },
          null,
          2,
        ),
      },
    ],
  };
}
