import { SAMPLE_RATE } from './live.audio';

/**
 * Which stretch of the recording a model hears next, and which of its words are final.
 *
 * A model hears everything since its last final line, over and over, as more is
 * said. A line is final once enough sound follows it that hearing more cannot
 * change it; the rest is shown as still being worked out.
 */

const seconds = (value: number): number => Math.round(value * SAMPLE_RATE);

/** The longest stretch sent at once. The server refuses more than 30 seconds. */
const LONGEST = seconds(20);
const FIRST_PIECE = seconds(1);
const NEW_SOUND = seconds(0.5);
/** Less than this holds no word. */
const SHORTEST = seconds(0.2);
/** A line this close to the end of the sound may still be going on. */
const TAIL_MS = 1200;
/** Silence longer than this is left behind, all but its last second. */
const SILENCE = seconds(6);

export interface Line {
  start_ms: number;
  end_ms: number;
  text: string;
  confidence: number;
}

export interface Stretch {
  from: number;
  to: number;
  /** As long as a stretch gets: something in it has to become final. */
  full: boolean;
  /** Nothing more will follow. */
  last: boolean;
}

/** The next stretch to hear, or null when there is not enough new sound (or none will come). */
export function nextStretch(from: number, heardTo: number, length: number, ended: boolean): Stretch | null {
  const to = Math.min(length, from + LONGEST);
  const size = to - from;
  const last = ended && to === length;
  if (size < SHORTEST) return null;
  if (!last && size < LONGEST && (size < FIRST_PIECE || to - heardTo < NEW_SOUND)) return null;
  return { from, to, full: size === LONGEST, last };
}

export interface Settled {
  final: Line[];
  pending: Line[];
  /** Where the next stretch starts. */
  next: number;
}

const inSamples = (ms: number): number => Math.round((ms * SAMPLE_RATE) / 1000);

function whenSilent({ from, to, full }: Stretch): number {
  if (full) return to;
  return to - from > SILENCE ? to - SAMPLE_RATE : from;
}

/** Split what was heard in a stretch into final lines and lines that may still change. */
export function settle(lines: readonly Line[], stretch: Stretch): Settled {
  const { from, to, full, last } = stretch;
  if (last) return { final: [...lines], pending: [], next: to };
  if (lines.length === 0) return { final: [], pending: [], next: whenSilent(stretch) };
  const safeUntil = ((to - from) * 1000) / SAMPLE_RATE - TAIL_MS;
  const open = lines.findIndex((line) => line.end_ms <= 0 || line.end_ms > safeUntil);
  const count = open === -1 ? lines.length : open;
  const closed = lines.slice(0, count).at(-1);
  if (closed) return { final: lines.slice(0, count), pending: lines.slice(count), next: from + inSamples(closed.end_ms) };
  // One line filled the whole stretch: waiting longer would never end.
  return full ? { final: [...lines], pending: [], next: to } : { final: [], pending: [...lines], next: from };
}
