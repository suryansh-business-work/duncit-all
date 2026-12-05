/**
 * Live dictation: the device's own speech engine (the browser's
 * SpeechRecognition, or the Android / iOS recognizer) writes the words while
 * somebody speaks, so nothing waits for the server.
 *
 * Two modes, picked from the arrow beside the mic and remembered per device:
 *  - LIVE: the device's words are the words.
 *  - LIVE_ACCURATE: the device writes live, and on stop the recording is read
 *    once by the server (Whisper); its words replace the live ones.
 *
 * Framework free: the portals, mWeb and the native app settle the words the
 * same way. Only the engine and the recorder differ per platform.
 */

export const DICTATION_MODES = ['LIVE', 'LIVE_ACCURATE'] as const;
export type DictationMode = (typeof DICTATION_MODES)[number];

/** Live words with nothing else: the fastest, and what a new device starts with. */
export const DEFAULT_DICTATION_MODE: DictationMode = 'LIVE';

/** Where a device keeps the person's choice (localStorage on the web, the secure store on a phone). */
export const DICTATION_MODE_STORAGE_KEY = 'duncit.dictation.mode';

/** A stored choice, or the default when nothing (or something unknown) was stored. */
export function parseDictationMode(raw: unknown): DictationMode {
  return DICTATION_MODES.find((mode) => mode === raw) ?? DEFAULT_DICTATION_MODE;
}

/**
 * The language the device engine listens in, from the app's locale: Hindi for
 * a Hindi app, otherwise Indian English, which also writes Hinglish.
 */
export function dictationLanguage(locale: string | undefined): string {
  return locale?.toLowerCase().startsWith('hi') ? 'hi-IN' : 'en-IN';
}

/** Words heard so far: the settled words, then the ones the engine is still unsure of. */
export function joinHeard(...parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
}

/** What a device engine heard by the time it stopped. */
export interface LiveHeard {
  words: string;
  /** False when the engine broke off (no network, the mic taken), so the words may be short. */
  complete: boolean;
}

/**
 * The words a dictation ends with.
 *  - LIVE, and the engine finished: its words, at once.
 *  - LIVE_ACCURATE, no engine, or an engine that broke off: the server reads the
 *    recording, and its words win; when it hears nothing or fails, the live
 *    words stand.
 * Resolves to null when nothing was heard; throws only when the server failed
 * and there are no live words to fall back on.
 */
export async function settleHeard(
  mode: DictationMode,
  live: LiveHeard | null,
  readRecording: () => Promise<string | null>,
): Promise<string | null> {
  const heard = live?.words.trim() ?? '';
  if (mode === 'LIVE' && live?.complete) return heard || null;
  try {
    return (await readRecording())?.trim() || heard || null;
  } catch (error) {
    if (heard) return heard;
    throw error;
  }
}
