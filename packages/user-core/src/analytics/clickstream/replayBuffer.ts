/**
 * Session-replay capture, in chunks: what a surface records (mWeb's sanitized
 * DOM mutations, the apps' wireframe deltas) is buffered and uploaded every
 * `maxEvents` events or `maxMs`, numbered within its session. A refusal the
 * server means (switched off, not sampled, excluded, quota) stops capture at
 * once; a failed upload is retried a few times, then given up — replay never
 * outweighs the app.
 */

export type ReplayKind = 'DOM' | 'UI_STATE' | 'SNAPSHOT';

export interface ReplayChunk {
  session_id: string;
  seq: number;
  kind: ReplayKind;
  screen: string;
  started_at: string;
  ended_at: string;
  event_count: number;
  events: readonly unknown[];
}

export interface ReplayUploadAnswer {
  stored: boolean;
  reason: string | null;
}

export interface ReplayBufferOptions {
  kind: ReplayKind;
  sessionId: () => string;
  screen: () => string;
  upload: (chunk: ReplayChunk) => Promise<ReplayUploadAnswer>;
  /** Called once when capture stops for good (a refusal), so the surface can detach its recorder. */
  onStop?: (reason: string) => void;
  maxEvents?: number;
  maxMs?: number;
  maxPending?: number;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/** Refusals that mean "do not send more", as opposed to a passing failure. */
const FINAL = new Set(['NO_CONSENT', 'SWITCHED_OFF', 'EXCLUDED_SCREEN', 'NOT_SAMPLED', 'QUOTA']);

export function createReplayBuffer(options: ReplayBufferOptions) {
  const now = options.now ?? Date.now;
  const setTimer = options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const maxEvents = options.maxEvents ?? 200;
  const maxMs = options.maxMs ?? 10_000;
  const maxPending = options.maxPending ?? 3;
  let events: unknown[] = [];
  let startedAt = 0;
  let timer: unknown = null;
  let stopped = false;
  let session = '';
  let seq = 0;
  let pending: { chunk: ReplayChunk; tries: number }[] = [];
  let uploading = false;

  const stop = (reason: string) => {
    if (stopped) return;
    stopped = true;
    events = [];
    pending = [];
    if (timer !== null) clearTimer(timer);
    timer = null;
    options.onStop?.(reason);
  };

  const sendPending = async () => {
    if (uploading) return;
    uploading = true;
    // stop() empties pending, so a refusal ends this loop too.
    // Read through a variable rather than pending[0] each time: the apps compile with noUncheckedIndexedAccess.
    let item = pending[0];
    while (item) {
      const answer = await options.upload(item.chunk).catch(() => ({ stored: false, reason: 'NETWORK' }));
      if (answer.stored) {
        pending.shift();
        item = pending[0];
        continue;
      }
      if (answer.reason && FINAL.has(answer.reason)) {
        stop(answer.reason);
        break;
      }
      item.tries += 1;
      // Given up after three tries; the next chunk still goes.
      if (item.tries >= 3) pending.shift();
      break;
    }
    uploading = false;
  };

  const cut = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    // Nothing is buffered after stop(): it empties the buffer and push() refuses.
    if (events.length === 0) return;
    const id = options.sessionId();
    if (id !== session) {
      session = id;
      seq = 0;
    }
    const chunk: ReplayChunk = {
      session_id: id, seq: seq++, kind: options.kind, screen: options.screen(), started_at: new Date(startedAt).toISOString(),
      ended_at: new Date(now()).toISOString(), event_count: events.length, events,
    };
    events = [];
    pending = [...pending, { chunk, tries: 0 }].slice(-maxPending);
    // sendPending() catches every upload failure itself: it never rejects.
    sendPending();
  };

  return {
    push(event: unknown): void {
      if (stopped) return;
      if (events.length === 0) {
        startedAt = now();
        timer = setTimer(cut, maxMs);
      }
      events.push(event);
      if (events.length >= maxEvents) cut();
    },
    /** Sends what is buffered now (the app is going to the background). */
    flush: () => cut(),
    stop: () => stop('STOPPED'),
    isStopped: () => stopped,
  };
}
