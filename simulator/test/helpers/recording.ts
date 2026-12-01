import type { Page } from 'playwright-core';
import { expect } from 'vitest';
import { EventLog, type EventActor, type WorkerEvent } from '../../src/browser/events.ts';
import { FrameCapture } from '../../src/browser/capture.ts';
import type { BrowserSession } from '../../src/browser/session.ts';
import { Recorder, type RecordingSpec } from '../../src/recording/recorder.ts';
import { FakeContext, type FakePage } from './browser.ts';
import { tempDir } from './files.ts';
import { FakeTools } from './tools.ts';

export const RECORDING: RecordingSpec = { id: 'c'.repeat(24), width: 1080, height: 1920, fps: 30, crf: 21, max_ms: 60_000 };

/** What a recorder sees of a session: a picture, a log, and whether the privacy guard answers. */
export class RecordedSession {
  readonly events = new EventLog();
  readonly capture = new FrameCapture();
  guarded = true;
  isOpen = true;
  actor: EventActor = 'HUMAN';
  readonly guardListeners = new Set<(ok: boolean) => void>();

  onGuard(listener: (ok: boolean) => void): () => void {
    this.guardListeners.add(listener);
    return () => {
      this.guardListeners.delete(listener);
    };
  }

  /** The guard stops or starts answering, as a navigation makes it do. */
  guard(ok: boolean): void {
    this.guarded = ok;
    this.capture.hold(!ok);
    for (const listener of this.guardListeners) listener(ok);
  }

  /** The recording's own events, in order. */
  get told(): WorkerEvent[] {
    return this.events.after(0, 5_000).filter((event) => event.category === 'RECORDING');
  }
}

/** A time in the recording, to within a frame or so: its clock ticks in whole frames. */
export const about = (ms: number): number => expect.closeTo(ms, -2) as unknown as number;

export interface Subject {
  session: RecordedSession;
  page: FakePage;
  tools: FakeTools;
  recorder: Recorder;
  workDir: string;
}

/** A recorder of a page that has painted one frame, 'one'. Not started. */
export async function recorderOf(changes: Partial<RecordingSpec> = {}): Promise<Subject> {
  const session = new RecordedSession();
  const page = new FakeContext().openTab();
  await session.capture.attach(page as unknown as Page, { width: 2, height: 2 });
  page.paint('one');
  const tools = new FakeTools();
  const workDir = await tempDir();
  const recorder = new Recorder(session as unknown as BrowserSession, { ...RECORDING, ...changes }, tools, workDir);
  return { session, page, tools, recorder, workDir };
}
