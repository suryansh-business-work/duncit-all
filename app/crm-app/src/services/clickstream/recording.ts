import type { ClickstreamClientConfig } from '@duncit/user-core';
import { fireAndForget, logs } from '@duncit/logs';

import type { RecordingAnswer, RecordingBatch } from './upload';

/**
 * Screen recording (Clickstream › Screen Recording): low-frame-rate JPEG
 * frames of the app's root view, batched to /clickstream/recording. Off by
 * default and, even when switched on, only on a screen a rule names
 * (`gate.mayRecord`), with the analytics consent, on Wi-Fi when the rules say
 * so and above the battery floor. It stops when the server says stop, when
 * the screen changes, when the app goes to the background, and at the rules'
 * length and size limits. A build without the capture module never records.
 */

export type Rules = ClickstreamClientConfig['recording'];

export interface RecorderDeps {
  /** One JPEG of the root view as base64, or null when it cannot be taken. */
  capture: (width: number, height: number) => Promise<string | null>;
  upload: (batch: RecordingBatch) => Promise<RecordingAnswer | null>;
  window: () => { width: number; height: number };
  sessionId: () => string;
  now?: () => number;
  setInterval?: (run: () => void, ms: number) => unknown;
  clearInterval?: (handle: unknown) => void;
  newKey?: () => string;
}

/** The server's ceilings: 5 fps, 300 frames and a 6 MB body per batch. */
const MAX_FPS = 5;
const MAX_FRAMES_PER_BATCH = 300;
const MAX_BATCH_BYTES = 5_000_000;
/** A batch leaves at least every this many seconds of frames. */
const BATCH_SECONDS = 10;

interface Session {
  screen: string;
  rules: Rules;
  key: string;
  startedAt: number;
  fps: number;
  width: number;
  height: number;
  seq: number;
  sentBytes: number;
  frames: { t_ms: number; data_b64: string }[];
  last: { t_ms: number; data_b64: string } | null;
  timer: unknown;
  busy: boolean;
}

/**
 * What a batch carries: the frames taken since the last one. The closing batch
 * of a recording that already sent some repeats its last frame when nothing is
 * left, so the server still hears it end (a batch holds at least one frame).
 */
function framesToSend(session: Session, final: boolean): Session['frames'] {
  if (session.frames.length > 0) return session.frames;
  if (final && session.last && session.seq > 0) return [session.last];
  return [];
}

export function createScreenRecorder(deps: RecorderDeps) {
  const now = deps.now ?? Date.now;
  const every = deps.setInterval ?? ((run: () => void, ms: number) => setInterval(run, ms));
  const clear =
    deps.clearInterval ??
    ((handle: unknown) => clearInterval(handle as ReturnType<typeof setInterval>));
  const newKey =
    deps.newKey ?? (() => `${now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  let current: Session | null = null;

  const end = (session: Session) => {
    clear(session.timer);
    if (current === session) current = null;
  };

  const send = async (session: Session, final: boolean) => {
    const frames = framesToSend(session, final);
    session.frames = [];
    if (frames.length === 0) return;
    const bytes = frames.reduce((sum, frame) => sum + frame.data_b64.length, 0);
    session.sentBytes += bytes;
    const seq = session.seq;
    session.seq += 1;
    const answer = await deps
      .upload({
        recording_key: session.key,
        session_id: deps.sessionId(),
        screen: session.screen,
        seq,
        fps: session.fps,
        width: session.width,
        height: session.height,
        started_at: new Date(session.startedAt).toISOString(),
        final,
        frames,
      })
      .catch(() => null);
    // The server says stop (a limit, a switch, consent): no frame more.
    if (answer?.stop) end(session);
  };

  const batchFull = (session: Session) => {
    const bytes = session.frames.reduce((sum, frame) => sum + frame.data_b64.length, 0);
    const limit = Math.min(MAX_BATCH_BYTES, session.rules.upload_max_bytes);
    return (
      session.frames.length >= Math.min(MAX_FRAMES_PER_BATCH, session.fps * BATCH_SECONDS) ||
      bytes >= limit * 0.8
    );
  };

  const tick = async (session: Session) => {
    if (session.busy || current !== session) return;
    const t_ms = now() - session.startedAt;
    const overTime = t_ms >= session.rules.max_duration_seconds * 1000;
    const overSize = session.sentBytes >= session.rules.max_bytes;
    if (overTime || overSize) {
      stop();
      return;
    }
    session.busy = true;
    const data = await deps.capture(session.width, session.height).catch(() => null);
    session.busy = false;
    if (!data || current !== session) return;
    session.last = { t_ms, data_b64: data };
    session.frames.push(session.last);
    if (batchFull(session)) await send(session, false);
  };

  function stop(): void {
    const session = current;
    if (!session) return;
    end(session);
    fireAndForget(send(session, true), logs.crmApp, 'crm-app/clickstream', 'recordingStop');
  }

  return {
    /** Starts recording this screen under these rules; a recording of another screen ends first. */
    start(screen: string, rules: Rules): void {
      if (current?.screen === screen) return;
      stop();
      const view = deps.window();
      const scale = Math.min(1, Math.max(0.1, rules.resolution_scale));
      const fps = Math.min(MAX_FPS, Math.max(1, Math.round(rules.fps)));
      const session: Session = {
        screen,
        rules,
        key: newKey(),
        startedAt: now(),
        fps,
        width: Math.max(1, Math.round(view.width * scale)),
        height: Math.max(1, Math.round(view.height * scale)),
        seq: 0,
        sentBytes: 0,
        frames: [],
        last: null,
        timer: null,
        busy: false,
      };
      current = session;
      session.timer = every(
        () => fireAndForget(tick(session), logs.crmApp, 'crm-app/clickstream', 'recordingTick'),
        Math.round(1000 / fps),
      );
    },
    stop,
    recordingScreen: (): string | null => current?.screen ?? null,
  };
}

export type ScreenRecorder = ReturnType<typeof createScreenRecorder>;
