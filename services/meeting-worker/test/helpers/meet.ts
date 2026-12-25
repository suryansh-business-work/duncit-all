import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';
import type { Capture } from '../../src/audio/capture.ts';
import type { Heard } from '../../src/audio/level.ts';
import type { Sink } from '../../src/audio/pulse.ts';
import type { MeetBrowser, MeetPage, PageSnapshot } from '../../src/meet/driver.ts';
import type { SessionDeps } from '../../src/sessions/session.ts';
import type { SessionSpec } from '../../src/sessions/spec.ts';
import type { Timing } from '../../src/sessions/timing.ts';

export const snap = (over: Partial<PageSnapshot> = {}): PageSnapshot => ({
  text: '',
  leaveButton: false,
  nameInput: false,
  joinButton: false,
  peopleLabel: null,
  url: 'https://meet.google.com/abc-defg-hij',
  tiles: 0,
  ...over,
});

export const LOADING = snap();
export const PRE_JOIN = snap({ text: 'Ready to join? Your name Ask to join', nameInput: true, joinButton: true });
export const WAITING = snap({ text: 'Asking to be let in…' });
export const inCall = (people: number | null = 3): PageSnapshot =>
  snap({ text: 'Leave call', leaveButton: true, peopleLabel: people === null ? null : `Show everyone ${people}` });
export const screen = (text: string): PageSnapshot => snap({ text });

export const LOUD: Heard = { seconds: 5, quietSeconds: 0, loud: true };
export const QUIET: Heard = { seconds: 5, quietSeconds: 5, loud: false };

/** What a page shows on each look: the last one repeats. */
export type Screens = (turn: number) => PageSnapshot;
export const sequence =
  (...screens: PageSnapshot[]): Screens =>
  (turn) =>
    screens[Math.min(turn, screens.length - 1)] as PageSnapshot;

export class FakeMeetPage implements MeetPage {
  gone = false;
  turns = 0;
  private readonly screens: Screens;
  /** Runs on each look, before the page answers. */
  onLook: (turn: number) => void = () => undefined;

  constructor(screens: Screens) {
    this.screens = screens;
  }

  readonly snapshot = vi.fn(async () => {
    const turn = this.turns++;
    this.onLook(turn);
    return this.screens(turn);
  });
  readonly prepare = vi.fn(async () => undefined);
  readonly askToJoin = vi.fn(async (_name: string) => true);
  readonly sendChat = vi.fn(async (_message: string) => true);
  readonly leave = vi.fn(async () => undefined);
}

export class FakeBrowser implements MeetBrowser {
  readonly page: FakeMeetPage;
  constructor(page: FakeMeetPage) {
    this.page = page;
  }
  readonly open = vi.fn(async (_url: string): Promise<MeetPage> => this.page);
  readonly close = vi.fn(async () => undefined);
}

export class FakeCapture implements Capture {
  running = true;
  readonly stop = vi.fn(async () => {
    this.running = false;
  });
}

export const TEST_TIMING: Timing = {
  joinPollMs: 1_000,
  meetingPollMs: 5_000,
  joinScreenMs: 10_000,
  askRetryMs: 3_000,
  maxAsks: 2,
  launchMs: 1_000,
  stepMs: 1_000,
  lostGraceMs: 15_000,
  rejoinAttempts: 2,
  lateGraceMs: 60_000,
};

export const SPEC: SessionSpec = {
  id: 'sess_001',
  meeting_url: 'https://meet.google.com/abc-defg-hij?authuser=0',
  display_name: 'Duncit Notetaker',
  max_minutes: 5,
  segment_seconds: 60,
  alone_minutes: 1,
  admission_timeout_seconds: 60,
  consent_message: 'Duncit Notetaker is recording this call for notes.',
  silence_minutes: 0,
  silence_warning_minutes: 1,
  silence_message: '',
};

export interface Harness {
  deps: SessionDeps;
  clock: { now: number };
  browsers: FakeBrowser[];
  captures: FakeCapture[];
  launch: ReturnType<typeof vi.fn>;
  sinks: { create: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  capture: ReturnType<typeof vi.fn>;
  /** What the recording sounds like on every look: someone talking, unless a test says otherwise. */
  audio: { heard: Heard };
}

/**
 * A session's world: each launch opens the next page given (the last repeats),
 * and every sleep moves a fake clock instead of waiting.
 */
export function harness(pages: FakeMeetPage[], timing: Partial<Timing> = {}): Harness {
  const clock = { now: 1_000_000 };
  const browsers: FakeBrowser[] = [];
  const captures: FakeCapture[] = [];
  const launch = vi.fn(async (_sink: string): Promise<MeetBrowser> => {
    const browser = new FakeBrowser(pages[Math.min(browsers.length, pages.length - 1)] as FakeMeetPage);
    browsers.push(browser);
    return browser;
  });
  const sinks = {
    create: vi.fn(async (id: string): Promise<Sink> => ({ name: `notetaker_${id}`, module: '42' })),
    remove: vi.fn(async (_sink: Sink) => undefined),
  };
  const capture = vi.fn((_source: string, _dir: string, _seconds: number) => {
    const made = new FakeCapture();
    captures.push(made);
    return made;
  });
  const audio: Harness['audio'] = { heard: LOUD };
  const deps: SessionDeps = {
    launch,
    sinks,
    capture,
    listen: () => async () => audio.heard,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    },
    timing: { ...TEST_TIMING, ...timing },
  };
  return { deps, clock, browsers, captures, launch, sinks, capture, audio };
}

export const tempDir = (): Promise<string> => mkdtemp(path.join(os.tmpdir(), 'meeting-worker-'));

/** A WAV file of the given length in seconds (16 kHz mono 16-bit, 44-byte header). */
export const wavBytes = (seconds: number): Buffer => Buffer.alloc(44 + seconds * 32_000);
