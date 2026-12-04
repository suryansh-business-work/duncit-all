import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { SAMPLE_RATE, type Recording } from './live.audio';
import { nextStretch, settle, type Line, type Stretch } from './live.phrases';
import { hearPiece, LiveError, type LivePiece } from './live.rest';

const AUTO = 'auto';
const IDLE_MS = 200;
const BUSY_MS = 2000;

export type TestState = 'LISTENING' | 'CATCHING_UP' | 'WAITING' | 'DONE' | 'FAILED';

export interface TestView {
  state: TestState;
  error: string;
  final: Line[];
  pending: Line[];
  language: string;
  /** Processing time over playing time of everything heard so far; null before the first answer. */
  factor: number | null;
  /** How long the last answer took, from asking to showing. */
  delayMs: number;
  /** What loading the model took, when it had to be loaded. */
  loadMs: number;
  /** Said, and not read yet. */
  behindMs: number;
}

const START: TestView = { state: 'LISTENING', error: '', final: [], pending: [], language: '', factor: null, delayMs: 0, loadMs: 0, behindMs: 0 };

interface Progress {
  from: number;
  heardTo: number;
  language: string;
  runMs: number;
  audioMs: number;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const inMs = (samples: number): number => Math.round((samples * 1000) / SAMPLE_RATE);

/** Lines on the clock of the whole recording. */
const placed = (lines: Line[], from: number): Line[] => lines.map((line) => ({ ...line, start_ms: line.start_ms + inMs(from), end_ms: line.end_ms + inMs(from) }));

/** One model reading one recording while it grows, until all of it is read. */
export function useModelTest(model: string, language: string, recording: Recording) {
  const { t } = useTranslation();
  const [view, setView] = useState<TestView>(START);
  const [attempt, setAttempt] = useState(0);
  const progress = useRef<Progress>({ from: 0, heardTo: 0, language, runMs: 0, audioMs: 0 });
  const failedText = t('speech.actionFailed');

  useEffect(() => {
    const aborter = new AbortController();
    const { signal } = aborter;
    const now = progress.current;
    const show = (patch: Partial<TestView>) => setView((before) => ({ ...before, ...patch }));

    const take = (piece: LivePiece, stretch: Stretch, askedAt: number) => {
      const heard = piece.segments.length > 0;
      const { final, pending, next } = settle(piece.segments, stretch);
      now.from = next;
      now.heardTo = stretch.to;
      now.runMs += piece.run_ms;
      now.audioMs += piece.audio_ms;
      // The language of the first words heard is kept: working it out again for every piece doubles the work.
      if (heard && now.language === AUTO) now.language = piece.language;
      setView((before) => ({
        ...before,
        state: recording.ended ? 'CATCHING_UP' : 'LISTENING',
        final: [...before.final, ...placed(final, stretch.from)],
        pending: placed(pending, stretch.from),
        language: heard ? piece.language : before.language,
        factor: now.runMs / now.audioMs,
        delayMs: Date.now() - askedAt,
        loadMs: Math.max(before.loadMs, piece.load_ms),
        behindMs: inMs(recording.length - stretch.to),
      }));
    };

    /** Resolves to whether to go on. */
    const hear = async (stretch: Stretch): Promise<boolean> => {
      const askedAt = Date.now();
      try {
        const piece = await hearPiece({ model, language: now.language, samples: recording.slice(stretch.from, stretch.to), signal });
        if (!signal.aborted) take(piece, stretch, askedAt);
        return true;
      } catch (error) {
        if (signal.aborted) return false;
        // Waiting is only worth it while somebody still speaks: once they stopped, the test ends instead of waiting on.
        if (error instanceof LiveError && error.busy && !recording.ended) {
          show({ state: 'WAITING' });
          await wait(BUSY_MS);
          return true;
        }
        logs.portal.tech.warn('SpeechLive', 'hear', { error, model });
        show({ state: 'FAILED', error: error instanceof LiveError ? error.message : failedText });
        return false;
      }
    };

    const run = async (): Promise<void> => {
      if (signal.aborted) return;
      const stretch = nextStretch(now.from, now.heardTo, recording.length, recording.ended);
      if (!stretch && recording.ended) {
        show({ state: 'DONE', pending: [], behindMs: 0 });
        return;
      }
      if (!stretch) await wait(IDLE_MS);
      else if (!(await hear(stretch))) return;
      await run();
    };
    run().catch((error: unknown) => logs.portal.tech.error('SpeechLive', 'run', { error, model }));
    return () => aborter.abort();
  }, [model, recording, attempt, failedText]);

  const retry = useCallback(() => {
    setView((before) => ({ ...before, state: 'CATCHING_UP', error: '' }));
    setAttempt((count) => count + 1);
  }, []);

  return { view, retry };
}
