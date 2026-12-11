import WebSocket from "ws";

/** Minimal CDP surface: one command in, one result out, on a tab-scoped socket. */
export interface CdpSession {
  send<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
  close(): void;
}

export class CdpError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CdpError";
  }
}

const HANDSHAKE_TIMEOUT_MS = 5_000;
const COMMAND_TIMEOUT_MS = 15_000;

/**
 * Open a tab-scoped CDP socket.
 *
 * The relay serves `/cdp/<capToken>/tab/<id>` as a direct Page-level endpoint: methods sent
 * without a `sessionId` are forwarded to that one tab, so no Target.attach handshake is needed.
 */
export function openCdpSession(
  wsUrl: string,
  options?: { commandTimeoutMs?: number },
): Promise<CdpSession> {
  const commandTimeoutMs = options?.commandTimeoutMs ?? COMMAND_TIMEOUT_MS;

  return new Promise<CdpSession>((resolve, reject) => {
    const socket = new WebSocket(wsUrl);
    const pending = new Map<
      number,
      { resolve: (value: unknown) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }
    >();
    let nextId = 1;
    let opened = false;

    const handshakeTimer = setTimeout(() => {
      socket.terminate();
      reject(new CdpError("CDP_TIMEOUT", `Timed out opening ${wsUrl}`));
    }, HANDSHAKE_TIMEOUT_MS);

    const failPending = (code: string, message: string): void => {
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new CdpError(code, message));
      }
      pending.clear();
    };

    socket.on("open", () => {
      opened = true;
      clearTimeout(handshakeTimer);
      resolve({
        send<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
          if (socket.readyState !== WebSocket.OPEN) {
            return Promise.reject(new CdpError("CDP_CLOSED", "CDP socket is not open"));
          }
          const id = nextId++;
          return new Promise<T>((res, rej) => {
            const timer = setTimeout(() => {
              pending.delete(id);
              rej(new CdpError("CDP_TIMEOUT", `${method} timed out after ${commandTimeoutMs}ms`));
            }, commandTimeoutMs);
            pending.set(id, { resolve: res as (value: unknown) => void, reject: rej, timer });
            socket.send(JSON.stringify({ id, method, params: params ?? {} }));
          });
        },
        close(): void {
          socket.close(1000, "done");
        },
      });
    });

    socket.on("message", (data: WebSocket.RawData) => {
      let message: { id?: number; result?: unknown; error?: { message?: string; code?: number } };
      try {
        message = JSON.parse(data.toString()) as typeof message;
      } catch {
        return;
      }
      if (typeof message.id !== "number") return;
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) {
        entry.reject(
          new CdpError("CDP_ERROR", message.error.message ?? `CDP error ${message.error.code ?? ""}`),
        );
      } else {
        entry.resolve(message.result ?? {});
      }
    });

    socket.on("error", (err: Error) => {
      clearTimeout(handshakeTimer);
      if (!opened) reject(new CdpError("CDP_SOCKET_ERROR", err.message));
      failPending("CDP_SOCKET_ERROR", err.message);
    });

    // A revoked authorization arrives as close code 4403; keep that distinct so callers can tell
    // "the user took the grant away" from "the socket died".
    socket.on("close", (code: number, reason: Buffer) => {
      clearTimeout(handshakeTimer);
      const text = reason.toString() || "CDP socket closed";
      if (!opened) {
        reject(new CdpError(code === 4403 ? "UNAUTHORIZED" : "CDP_CLOSED", text));
        return;
      }
      failPending(code === 4403 ? "UNAUTHORIZED" : "CDP_CLOSED", text);
    });
  });
}
