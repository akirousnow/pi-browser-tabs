import { parseTabMentions } from "@pi-browser-tabs/protocol";

/** A tab reference accepted at the MCP boundary. */
export type TabRef = { kind: "active" } | { kind: "id"; tabId: number };

export class TabRefError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TabRefError";
  }
}

const ACTIVE_ALIASES = new Set(["active", "current", "active-tab", "当前"]);

/**
 * Parse the tab argument.
 *
 * The MCP surface is deliberately permissive on input only: a reference copied out of a Pi
 * prompt (`$tab:142(example.com)`) resolves here, but nothing this server emits ever uses that
 * syntax, so other hosts never learn a Pi-only format.
 */
export function parseTabRef(input: number | string): TabRef {
  if (typeof input === "number") {
    if (Number.isInteger(input) && input > 0) return { kind: "id", tabId: input };
    throw new TabRefError(`Tab id must be a positive integer, got ${input}`);
  }

  const raw = input.trim();
  if (!raw) throw new TabRefError("Empty tab reference");

  if (ACTIVE_ALIASES.has(raw.toLowerCase())) return { kind: "active" };

  const mentions = parseTabMentions(raw);
  const only = mentions.length === 1 ? mentions[0] : undefined;
  if (only && only.raw === raw) {
    return only.kind === "active" ? { kind: "active" } : { kind: "id", tabId: only.tabId! };
  }

  const bare = raw.match(/^(?:tab[\s:_-]?|#)?(\d+)$/i);
  if (bare) {
    const tabId = Number.parseInt(bare[1]!, 10);
    if (tabId > 0) return { kind: "id", tabId };
  }

  throw new TabRefError(
    `Unrecognized tab reference "${input}". Use a tab id ("142"), "$tab:142(host)" or "active".`,
  );
}
