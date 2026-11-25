import type {
  AutocompleteItem,
  AutocompleteProvider,
  AutocompleteSuggestions,
} from "@earendil-works/pi-tui";
import {
  ACTIVE_TAB_TOKEN,
  extractDollarCompletionToken,
  formatTabSlug,
  formatTabToken,
  type AuthMode,
  type TabInfo,
} from "@pi-browser-tabs/protocol";

const MAX_SUGGESTIONS = 20;

export interface TabCompletionSource {
  isEnabled?(): boolean;
  getTabs(): TabInfo[];
  getActiveTab(): TabInfo | undefined;
  getAuthMode(): AuthMode;
  getLastUsedAt?(tabId: number): number;
  fuzzyFilter?<T>(items: T[], query: string, getText: (item: T) => string): T[];
}

function truncate(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1))}…`;
}

function defaultFuzzyFilter<T>(items: T[], query: string, getText: (item: T) => string): T[] {
  const needle = query.toLowerCase();
  const scored: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    const hay = getText(item).toLowerCase();
    const directIdx = hay.indexOf(needle);
    if (directIdx !== -1) {
      scored.push({ item, score: 1000 - directIdx });
      continue;
    }
    // Subsequence match fallback
    let qi = 0;
    for (let i = 0; i < hay.length && qi < needle.length; i += 1) {
      if (hay[i] === needle[qi]) qi += 1;
    }
    if (qi === needle.length) {
      scored.push({ item, score: 100 });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}

export function formatTabAutocompleteItem(tab: TabInfo): AutocompleteItem {
  const token = formatTabToken(tab);
  const slug = formatTabSlug(tab.url, tab.title);
  const markers = `${tab.attached ? "● " : ""}${tab.active ? "★ " : ""}`;
  const titlePart = truncate(tab.title || "(untitled)", 42);
  const urlPart = truncate(tab.url || "", 54);
  return {
    value: token,
    label: `${markers}$tab:${tab.tabId}(${slug})`,
    description: urlPart ? `${titlePart} — ${urlPart}` : titlePart,
  };
}

export function filterTabSuggestions(source: TabCompletionSource, query: string): AutocompleteItem[] {
  const authMode = source.getAuthMode();
  const eligible = source
    .getTabs()
    .filter((tab) => !tab.restricted && (authMode === "on-demand" || tab.allowed));

  if (eligible.length === 0) {
    return [];
  }

  // Normalize optional "tab:" prefix so users can type either "$git" or "$tab:git" or "$tab:142".
  const normalizedQuery = query.toLowerCase().startsWith("tab:") ? query.slice(4) : query;
  const trimmed = normalizedQuery.trim();
  const activeTab = source.getActiveTab();

  const items: AutocompleteItem[] = [];

  const shouldIncludeActiveAlias =
    activeTab !== undefined &&
    !activeTab.restricted &&
    (authMode === "on-demand" || activeTab.allowed) &&
    (!trimmed || "active".startsWith(trimmed.toLowerCase()));

  if (shouldIncludeActiveAlias && activeTab) {
    items.push({
      value: ACTIVE_TAB_TOKEN,
      label: `★ ${ACTIVE_TAB_TOKEN}`,
      description: `当前激活标签页 (#${activeTab.tabId}) — ${truncate(activeTab.title || activeTab.url, 46)}`,
    });
  }

  // Base sort: MRU recently referenced > attached > active > window/index
  const baseSorted = [...eligible].sort((a, b) => {
    const mruA = source.getLastUsedAt?.(a.tabId) ?? 0;
    const mruB = source.getLastUsedAt?.(b.tabId) ?? 0;
    if (mruA !== mruB) return mruB - mruA;
    if (a.attached !== b.attached) return a.attached ? -1 : 1;
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (a.windowId !== b.windowId) return a.windowId - b.windowId;
    return a.index - b.index;
  });

  if (!trimmed) {
    items.push(...baseSorted.slice(0, MAX_SUGGESTIONS - items.length).map(formatTabAutocompleteItem));
    return items;
  }

  // Exact/prefix numeric tabId match takes top priority
  if (/^\d+$/.test(trimmed)) {
    const idMatches = baseSorted.filter((tab) => String(tab.tabId).startsWith(trimmed));
    if (idMatches.length > 0) {
      items.push(...idMatches.slice(0, MAX_SUGGESTIONS - items.length).map(formatTabAutocompleteItem));
      return items;
    }
  }

  const filterFn = source.fuzzyFilter ?? defaultFuzzyFilter;
  const matched = filterFn(baseSorted, trimmed, (tab) => {
    const slug = formatTabSlug(tab.url, tab.title);
    return `${tab.tabId} ${slug} ${tab.title} ${tab.url}`;
  });

  items.push(...matched.slice(0, MAX_SUGGESTIONS - items.length).map(formatTabAutocompleteItem));
  return items;
}

export function createBrowserTabAutocompleteProvider(
  current: AutocompleteProvider,
  source: TabCompletionSource,
): AutocompleteProvider {
  const mergedTriggers = [...new Set([...(current.triggerCharacters ?? []), "$"])];

  return {
    triggerCharacters: mergedTriggers,

    async getSuggestions(lines, cursorLine, cursorCol, options): Promise<AutocompleteSuggestions | null> {
      if (source.isEnabled && !source.isEnabled()) {
        return current.getSuggestions(lines, cursorLine, cursorCol, options);
      }

      const currentLine = lines[cursorLine] ?? "";
      const textBeforeCursor = currentLine.slice(0, cursorCol);
      const token = extractDollarCompletionToken(textBeforeCursor, { allowAfterCjk: true });
      if (!token) {
        return current.getSuggestions(lines, cursorLine, cursorCol, options);
      }

      if (options.signal.aborted) {
        return null;
      }

      const items = filterTabSuggestions(source, token.query);
      if (items.length === 0) {
        // Stay silent when no tab matches (e.g. typing shell vars or prices like `$100`).
        return null;
      }

      return {
        items,
        prefix: token.prefix,
      };
    },

    applyCompletion(lines, cursorLine, cursorCol, item, prefix) {
      if (
        (!source.isEnabled || source.isEnabled()) &&
        prefix.startsWith("$") &&
        item.value.startsWith("$tab:")
      ) {
        const currentLine = lines[cursorLine] ?? "";
        const beforePrefix = currentLine.slice(0, Math.max(0, cursorCol - prefix.length));
        const afterCursor = currentLine.slice(cursorCol);
        const needsSpace = afterCursor.length === 0 || !/^\s/.test(afterCursor);
        const suffix = needsSpace ? " " : "";
        const nextLine = `${beforePrefix}${item.value}${suffix}${afterCursor}`;
        const nextLines = [...lines];
        nextLines[cursorLine] = nextLine;
        return {
          lines: nextLines,
          cursorLine,
          cursorCol: beforePrefix.length + item.value.length + suffix.length,
        };
      }

      return current.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
    },

    shouldTriggerFileCompletion(lines, cursorLine, cursorCol) {
      return current.shouldTriggerFileCompletion?.(lines, cursorLine, cursorCol) ?? true;
    },
  };
}
