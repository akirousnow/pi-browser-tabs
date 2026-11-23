declare module "@earendil-works/pi-tui" {
  export interface AutocompleteItem {
    value: string;
    label: string;
    description?: string;
  }

  export interface AutocompleteSuggestions {
    items: AutocompleteItem[];
    prefix: string;
  }

  export interface AutocompleteProvider {
    triggerCharacters?: string[];
    getSuggestions(
      lines: string[],
      cursorLine: number,
      cursorCol: number,
      options: { signal: AbortSignal; force?: boolean },
    ): Promise<AutocompleteSuggestions | null>;
    applyCompletion(
      lines: string[],
      cursorLine: number,
      cursorCol: number,
      item: AutocompleteItem,
      prefix: string,
    ): {
      lines: string[];
      cursorLine: number;
      cursorCol: number;
    };
    shouldTriggerFileCompletion?(lines: string[], cursorLine: number, cursorCol: number): boolean;
  }

  export function fuzzyFilter<T>(items: T[], query: string, getText: (item: T) => string): T[];
}

declare module "@earendil-works/pi-coding-agent" {
  import type { AutocompleteItem, AutocompleteProvider } from "@earendil-works/pi-tui";

  export type AutocompleteProviderFactory = (current: AutocompleteProvider) => AutocompleteProvider;

  export interface ExecOptions {
    cwd?: string;
    timeout?: number;
    signal?: AbortSignal;
  }

  export interface ExecResult {
    stdout: string;
    stderr: string;
    code: number;
    killed?: boolean;
  }

  export interface ExtensionUIContext {
    select(title: string, options: string[]): Promise<string | undefined>;
    confirm(title: string, message: string): Promise<boolean>;
    notify(message: string, type?: "info" | "warning" | "error"): void;
    setStatus(key: string, text: string | undefined): void;
    pasteToEditor(text: string): void;
    addAutocompleteProvider(factory: AutocompleteProviderFactory): void;
  }

  export interface ExtensionContext {
    ui: ExtensionUIContext;
    mode: "tui" | "rpc" | "json" | "print";
    hasUI: boolean;
    cwd: string;
  }

  export interface ExtensionCommandContext extends ExtensionContext {
    waitForIdle(): Promise<void>;
  }

  export interface BeforeAgentStartUserEvent {
    type: "before_agent_start";
    messageType: "user";
    prompt: string;
    readonly systemPrompt: string;
  }

  export interface BeforeAgentStartCustomEvent {
    type: "before_agent_start";
    messageType: "custom";
    readonly systemPrompt: string;
  }

  export type BeforeAgentStartEvent = BeforeAgentStartUserEvent | BeforeAgentStartCustomEvent;

  export interface BeforeAgentStartEventResult {
    message?: {
      customType: string;
      content: string;
      display: boolean;
      details?: unknown;
    };
    systemPrompt?: string;
  }

  export interface ToolCallEvent {
    type: "tool_call";
    toolCallId: string;
    toolName: string;
    input: Record<string, unknown>;
  }

  export interface SessionStartEvent {
    type: "session_start";
    reason: string;
  }

  export interface SessionShutdownEvent {
    type: "session_shutdown";
    reason: string;
  }

  export interface EventBus {
    emit(channel: string, data: unknown): void;
    on(channel: string, handler: (data: unknown) => void): () => void;
  }

  export interface ExtensionAPI {
    events: EventBus;
    on(
      event: "session_start",
      handler: (event: SessionStartEvent, ctx: ExtensionContext) => Promise<void> | void,
    ): () => void;
    on(
      event: "session_shutdown",
      handler: (event: SessionShutdownEvent, ctx: ExtensionContext) => Promise<void> | void,
    ): () => void;
    on(
      event: "before_agent_start",
      handler: (
        event: BeforeAgentStartEvent,
        ctx: ExtensionContext,
      ) => Promise<BeforeAgentStartEventResult | void> | BeforeAgentStartEventResult | void,
    ): () => void;
    on(
      event: "tool_call",
      handler: (event: ToolCallEvent, ctx: ExtensionContext) => Promise<void> | void,
    ): () => void;
    registerCommand(
      name: string,
      options: {
        description?: string;
        getArgumentCompletions?: (
          argumentPrefix: string,
        ) => AutocompleteItem[] | null | Promise<AutocompleteItem[] | null>;
        handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
      },
    ): void;
    exec(command: string, args: string[], options?: ExecOptions): Promise<ExecResult>;
  }
}
