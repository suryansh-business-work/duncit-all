/**
 * Dictation into a chat box, as every chat app shows it: while somebody speaks
 * the box becomes a bar with a live wave, and when they finish the words are
 * read on the server and either put in the box or sent straight away.
 *
 * Framework free: the portals, mWeb and the native app draw the same wave from
 * the same numbers and finish the same way. Only how the sound is measured
 * (a Web Audio analyser, or the recorder's metering on a phone) differs.
 */

import type { DictationMode } from './dictation-live';

/** How many bars the wave shows: about four seconds at one bar per tick. */
export const DICTATION_BARS = 48;
/** How often a new bar enters, in milliseconds. */
export const DICTATION_TICK_MS = 80;

/** How a dictation ends: thrown away, put in the box to edit, or sent at once. */
export type DictationEnd = 'CANCEL' | 'KEEP' | 'SEND';

/**
 * Not listening, listening, or reading the words of what was said. Reading
 * happens behind the box: the box stays usable and only the mic waits.
 */
export type DictationPhase = 'IDLE' | 'LISTENING' | 'READING';

/** The wave before anything is said: a flat line. */
export const silentLevels = (bars: number = DICTATION_BARS): number[] => new Array<number>(bars).fill(0);

const unit = (value: number): number => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** The newest loudness enters on the right and the oldest leaves on the left. */
export function pushLevel(levels: readonly number[], level: number, bars: number = DICTATION_BARS): number[] {
  return [...levels, unit(level)].slice(-bars);
}

/** Speech sits low on a plain scale, so it is lifted to fill the bar. */
const LIFT = 4;

/**
 * Loudness from 0 to 1 of one Web Audio frame (`getByteTimeDomainData`, where
 * silence is 128).
 */
export function levelFromWave(frame: ArrayLike<number>): number {
  if (frame.length === 0) return 0;
  const power = Array.from(frame, (byte) => ((byte - 128) / 128) ** 2).reduce((sum, square) => sum + square, 0);
  return unit(Math.sqrt(power / frame.length) * LIFT);
}

/** Quieter than this many decibels below the loudest is drawn as silence. */
const FLOOR_DB = -50;

/** Loudness from 0 to 1 of a recorder's metering in dBFS (0 is the loudest), as expo-audio reports it. */
export function levelFromDecibels(decibels: number | undefined): number {
  if (decibels === undefined) return 0;
  return unit((decibels - FLOOR_DB) / -FLOOR_DB);
}

/** Loudness from 0 to 1 of a phone speech recognizer's volume (-2 to 10, below 0 is inaudible). */
export function levelFromVolume(volume: number | undefined): number {
  if (volume === undefined) return 0;
  return unit(volume / 10);
}

export interface DictationVoice {
  /** Stop and read what was said: the words, or null when nothing was heard. */
  stop: () => Promise<string | null>;
  /** Stop and throw the sound away. */
  cancel: () => Promise<void> | void;
  /** The words heard so far, while it listens (empty when this device has no live engine). */
  heard?: string;
}

/** What a chat box needs from a platform's recorder (useDictation on the web, useAskDuncitVoice on a phone). */
export interface DictationControls extends DictationVoice {
  phase: DictationPhase;
  /** Loudness from 0 to 1, oldest first: the live wave. */
  levels: readonly number[];
  /** Start listening: resolves to why it could not, or null. */
  start: () => Promise<string | null>;
  /** How the words are made: live only, or live and then read again by the server. */
  mode?: DictationMode;
  /** Remembers a new choice on this device. */
  setMode?: (mode: DictationMode) => void;
  /** The device has a live engine; without one the words come from the server on stop. */
  liveSupported?: boolean;
}

export interface DictationBox {
  /** What is typed in the box already: what was said goes after it. */
  typed: string;
  /** The new text, or how to change the text the box holds by then (React's state setter takes both). */
  setText: (text: string | ((now: string) => string)) => void;
  send: (text: string) => void;
}

/** Dictated text goes after what is already typed. */
export const appendHeard = (typed: string, heard: string): string => (typed ? `${typed} ${heard}` : heard);

/** Emptied first: a box that cannot send right now puts the words back. */
function sendNow(box: DictationBox, heard: string): void {
  box.setText('');
  box.send(appendHeard(box.typed, heard));
}

/**
 * Words read after the bar has closed. Stop's live words give way to better
 * ones only while the box still holds them untouched: an edit made meanwhile
 * wins. Without live words they go after whatever the box holds by then. A late
 * Send sends what it meant when pressed, and empties the box only if untouched.
 */
function placeLate(end: DictationEnd, box: DictationBox, placed: string, heard: string): void {
  if (end === 'SEND') {
    box.setText((now) => (now.trim() === box.typed ? '' : now));
    box.send(appendHeard(box.typed, heard));
    return;
  }
  if (placed) {
    const better = appendHeard(box.typed, heard);
    box.setText((now) => (now === placed ? better : now));
    return;
  }
  box.setText((now) => appendHeard(now.trim(), heard));
}

/**
 * Finish a dictation. Resolves to false when nothing was heard at all, so the
 * box can say so; a failure to read is thrown.
 *
 * Nothing blocks the box. Send with live words sends them at once and throws
 * the sound away. Stop puts the live words in the box at once; what is still
 * to come (the engine's last words, the server's accuracy read, or the only
 * read on a device with no live engine) arrives behind it while the box is the
 * person's to edit. Only the mic waits for it (the READING phase).
 */
export async function endDictation(end: DictationEnd, voice: DictationVoice, box: DictationBox): Promise<boolean> {
  if (end === 'CANCEL') {
    await voice.cancel();
    return true;
  }
  const live = voice.heard?.trim();
  if (end === 'SEND' && live) {
    sendNow(box, live);
    await voice.cancel();
    return true;
  }
  const placed = live ? appendHeard(box.typed, live) : '';
  if (placed) box.setText(placed);
  const heard = await voice.stop();
  if (heard) placeLate(end, box, placed, heard);
  return Boolean(heard || placed);
}
