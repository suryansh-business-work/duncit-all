import { joinHeard, type LiveHeard } from '@duncit/utils';

/**
 * The browser's own speech engine (Chrome, Edge and Safari have it; Firefox
 * does not): words while somebody speaks, with nothing sent to our server.
 * Only the part of the Web Speech API that dictation uses is typed here.
 */

interface SpeechAlternative {
  readonly transcript: string;
}
interface SpeechResult {
  readonly isFinal: boolean;
  readonly [index: number]: SpeechAlternative | undefined;
}
interface SpeechResultEvent {
  readonly results: ArrayLike<SpeechResult>;
}
interface SpeechEngine {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
export type SpeechEngineClass = new () => SpeechEngine;

/** Errors that only mean nobody spoke yet, or that the engine was stopped on purpose. */
const HARMLESS = new Set(['no-speech', 'aborted']);
/** How long a stopped engine may take to hand over its last words. */
export const LIVE_STOP_WAIT_MS = 1500;

/** The browser's engine, or null when it has none. */
export function speechEngineClass(): SpeechEngineClass | null {
  const scope = globalThis as { SpeechRecognition?: SpeechEngineClass; webkitSpeechRecognition?: SpeechEngineClass };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export interface LiveSpeech {
  /** Stop and hand back every word heard. */
  stop: () => Promise<LiveHeard>;
  /** Stop and throw the words away. */
  abort: () => void;
}

/** The settled and unsure words of one run of the engine. */
function wordsOf(results: ArrayLike<SpeechResult>): { settled: string; unsure: string } {
  let settled = '';
  let unsure = '';
  for (const result of Array.from(results)) {
    const words = result[0]?.transcript ?? '';
    if (result.isFinal) settled = joinHeard(settled, words);
    else unsure = joinHeard(unsure, words);
  }
  return { settled, unsure };
}

/**
 * Listen until stopped. The browser ends a run after a long pause, so a new run
 * starts and the words carry on; an engine that breaks off (no network, the mic
 * refused) is reported as incomplete, and stops.
 */
export function startLiveSpeech(Engine: SpeechEngineClass, lang: string, onHeard: (words: string) => void): LiveSpeech {
  let earlier = '';
  let current = { settled: '', unsure: '' };
  let complete = true;
  let stopping = false;
  let finished: (() => void) | null = null;
  const all = () => joinHeard(earlier, current.settled, current.unsure);

  const run = (): SpeechEngine => {
    const engine = new Engine();
    engine.lang = lang;
    engine.continuous = true;
    engine.interimResults = true;
    engine.onresult = (event) => {
      current = wordsOf(event.results);
      onHeard(all());
    };
    engine.onerror = (event) => {
      if (!HARMLESS.has(event.error)) complete = false;
    };
    engine.onend = () => {
      earlier = all();
      current = { settled: '', unsure: '' };
      if (stopping || !complete) {
        live = null;
        finished?.();
        return;
      }
      live = restart();
    };
    engine.start();
    return engine;
  };
  const restart = (): SpeechEngine | null => {
    try {
      return run();
    } catch {
      // The browser refused to listen again: what was heard so far may be short.
      complete = false;
      return null;
    }
  };
  let live: SpeechEngine | null = run();

  return {
    stop: () =>
      new Promise<LiveHeard>((resolve) => {
        stopping = true;
        const timer = setTimeout(() => finish(), LIVE_STOP_WAIT_MS);
        function finish() {
          clearTimeout(timer);
          finished = null;
          resolve({ words: all(), complete });
        }
        finished = finish;
        if (live) live.stop();
        else finish();
      }),
    abort: () => {
      stopping = true;
      live?.abort();
    },
  };
}
