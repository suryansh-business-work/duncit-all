import { delayFor, sleep, type BackoffOptions } from './backoff.js';
import { previewFrame } from './preview.js';
import { count, record, text, type Json } from './util.js';

/**
 * ComfyUI's live messages for one run: which node it is on, how many steps are
 * done, and preview frames. A help, never the source of truth: whether a run is
 * queued, finished or failed is always read from `/queue` and `/history`, so a
 * socket that drops costs the picture on the page and nothing else.
 */

export interface SocketEvents {
  node: (nodeId: string) => void;
  step: (nodeId: string, value: number, max: number) => void;
  frame: (jpeg: Buffer) => void;
}

export interface RunSocket {
  close: () => void;
  connected: () => boolean;
}

/** ComfyUI names the node a message is about in one of two fields. */
const nodeOf = (data: Json): string => text(data.node) || text(data.display_node);

function onProgressState(data: Json, events: SocketEvents): void {
  for (const [id, raw] of Object.entries(record(data.nodes))) {
    const node = record(raw);
    if (text(node.state) === 'running') events.step(id, count(node.value), count(node.max));
  }
}

const HANDLERS: Readonly<Record<string, (data: Json, events: SocketEvents) => void>> = {
  executing: (data, events) => {
    if (nodeOf(data)) events.node(nodeOf(data));
  },
  progress: (data, events) => events.step(nodeOf(data), count(data.value), count(data.max)),
  progress_state: onProgressState,
};

/** One message; another run's are ignored. */
export function readMessage(message: string | ArrayBuffer, runId: string, events: SocketEvents): void {
  if (typeof message !== 'string') {
    const jpeg = previewFrame(Buffer.from(message), runId);
    if (jpeg) events.frame(jpeg);
    return;
  }
  let parsed: Json;
  try {
    parsed = record(JSON.parse(message) as unknown);
  } catch {
    return;
  }
  const data = record(parsed.data);
  if (text(data.prompt_id) === runId) HANDLERS[text(parsed.type)]?.(data, events);
}

/** Listens until closed, coming back after every drop. */
export function listen(url: string, runId: string, events: SocketEvents, backoff: BackoffOptions = {}): RunSocket {
  const stop = new AbortController();
  let socket: WebSocket | null = null;
  let open = false;

  const once = (): Promise<void> =>
    new Promise((resolve) => {
      const current = new WebSocket(url);
      socket = current;
      current.binaryType = 'arraybuffer';
      current.addEventListener('open', () => {
        open = true;
      });
      current.addEventListener('message', (event: MessageEvent) => readMessage(event.data as string | ArrayBuffer, runId, events));
      // A failed connection says both `error` and `close`; the close is the end of it.
      current.addEventListener('error', () => undefined);
      current.addEventListener('close', () => resolve());
    });

  const run = async (): Promise<void> => {
    for (let attempt = 0; !stop.signal.aborted; attempt += 1) {
      await once();
      attempt = open ? 0 : attempt;
      open = false;
      await sleep(delayFor(attempt, { baseMs: 500, maxMs: 10_000, ...backoff }), stop.signal);
    }
  };
  // Only a stop ends the loop, and a stop is the caller's own doing.
  run().catch(() => undefined);

  return {
    close: () => {
      stop.abort();
      socket?.close();
    },
    connected: () => open,
  };
}
