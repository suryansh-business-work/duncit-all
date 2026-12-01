import { logs } from '@observability/log';
import { getIo } from '@realtime/io';
import { workerFetch } from '../worker/simulatorWorker.client';
import type { WorkerEvent, WorkerSessionInfo } from '../worker/simulatorWorker.types';

/**
 * The live picture, from the worker to the people watching one session.
 *
 * One stream is read from the worker per watched session, however many people
 * watch it, and only while somebody does. Frames go out as volatile messages:
 * a slow viewer misses some and is never queued for, so watching cannot fill
 * this server's memory.
 */

export const LIVE_EVENTS = { frame: 'simulator:frame', events: 'simulator:events', ended: 'simulator:ended' } as const;

export const liveRoom = (sessionId: string): string => `simulator:${sessionId}`;

const VIEW_FPS = 12;
const HEADER_BYTES = 4;
/** Bigger than any frame the worker sends; a length beyond it means the stream is not one of ours. */
const MAX_FRAME_BYTES = 12 * 1024 * 1024;

/** Splits the worker's length-prefixed stream back into frames. */
export class FrameParser {
  private buffer: Buffer = Buffer.alloc(0);

  push(chunk: Uint8Array): Buffer[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const frames: Buffer[] = [];
    while (this.buffer.length >= HEADER_BYTES) {
      const length = this.buffer.readUInt32BE(0);
      if (length > MAX_FRAME_BYTES) throw new Error('The live picture is not readable');
      if (this.buffer.length < HEADER_BYTES + length) break;
      frames.push(this.buffer.subarray(HEADER_BYTES, HEADER_BYTES + length));
      this.buffer = this.buffer.subarray(HEADER_BYTES + length);
    }
    return frames;
  }
}

type Emit = (sessionId: string, event: string, payload: unknown) => void;

/** A frame may be missed; what happened, and that it ended, may not. */
export const toRoom: Emit = (sessionId, event, payload) => {
  const room = getIo().to(liveRoom(sessionId));
  (event === LIVE_EVENTS.frame ? room.volatile : room).emit(event, payload);
};

export class LiveHub {
  private readonly emit: Emit;
  private readonly watched = new Map<string, { viewers: Set<string>; abort: AbortController }>();

  constructor(emit: Emit = toRoom) {
    this.emit = emit;
  }

  /** Adds a viewer; the first one opens the stream. */
  watch(sessionId: string, viewerId: string): void {
    const entry = this.watched.get(sessionId);
    if (entry) {
      entry.viewers.add(viewerId);
      return;
    }
    const abort = new AbortController();
    this.watched.set(sessionId, { viewers: new Set([viewerId]), abort });
    this.relay(sessionId, abort.signal).catch((error: unknown) => {
      if (!abort.signal.aborted) logs.server.warn('simulator', 'live', { error, session: sessionId });
      this.end(sessionId, abort);
    });
  }

  /** Removes a viewer; the last one closes the stream. */
  unwatch(sessionId: string, viewerId: string): void {
    const entry = this.watched.get(sessionId);
    if (!entry) return;
    entry.viewers.delete(viewerId);
    if (entry.viewers.size > 0) return;
    this.watched.delete(sessionId);
    entry.abort.abort();
  }

  viewers(sessionId: string): number {
    return this.watched.get(sessionId)?.viewers.size ?? 0;
  }

  private async relay(sessionId: string, signal: AbortSignal): Promise<void> {
    const response = await workerFetch('browser', `/sessions/${sessionId}/frames?fps=${VIEW_FPS}`, { signal });
    const parser = new FrameParser();
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      for (const frame of parser.push(chunk)) this.emit(sessionId, LIVE_EVENTS.frame, { session_id: sessionId, frame });
    }
    throw new Error('The live picture ended');
  }

  private end(sessionId: string, abort: AbortController): void {
    if (this.watched.get(sessionId)?.abort !== abort) return;
    this.watched.delete(sessionId);
    this.emit(sessionId, LIVE_EVENTS.ended, { session_id: sessionId });
  }
}

export const liveHub = new LiveHub();

/** Sends what just happened to whoever is watching. Nobody watching, or no socket server, is fine. */
export function emitSessionEvents(sessionId: string, events: readonly WorkerEvent[], info: WorkerSessionInfo): void {
  try {
    toRoom(sessionId, LIVE_EVENTS.events, { session_id: sessionId, events, info });
  } catch (error) {
    logs.server.debug('simulator', 'live', { error });
  }
}
