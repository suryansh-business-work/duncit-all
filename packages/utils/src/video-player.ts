/**
 * The common video player's core — captions, speed, seeking, the buffered bar,
 * keyboard shortcuts and playlist progress. Framework-free (rule 56): the
 * website's vanilla player, mWeb's MUI player and the native Tamagui player all
 * read these, so a shortcut, a caption or a "Done / Remaining" count can never
 * differ between them. Time labels use `formatTutorialDuration` and the back /
 * forward step is `TUTORIAL_SEEK_STEP` (both in `./tutorials`) — not repeated here.
 */
import { TUTORIAL_LANGUAGES } from './tutorials';

/** One caption line on screen from `start_ms` until (not including) `end_ms`. */
export interface CaptionCue {
  start_ms: number;
  end_ms: number;
  text: string;
}

/** Languages a caption track is made in — the same pair a tutorial is recorded in. */
export const CAPTION_LANGUAGES = TUTORIAL_LANGUAGES;
export type CaptionLanguage = (typeof CAPTION_LANGUAGES)[number];

/** Longest single caption the server keeps — the forms check the same number. */
export const CAPTION_CUE_MAX_CHARS = 200;

/** Most cues one track may hold. */
export const CAPTION_MAX_CUES = 2000;

const TIMESTAMP = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/;
/** Blocks that are not cues: the file header and VTT comments / styles / regions. */
const SKIPPED_BLOCK = /^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/;

/** `01:02:03.450`, `02:03,450` or `02:03` → milliseconds; null when it is not a timestamp. */
function parseTimestamp(value: string): number | null {
  const match = TIMESTAMP.exec(value.trim());
  if (!match || Number(match[3]) > 59) return null;
  const hours = Number(match[1] ?? 0);
  const fraction = Number((match[4] ?? '0').padEnd(3, '0'));
  return ((hours * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 + fraction;
}

/** Cue lines as plain text: tags dropped, the entities a VTT body escapes turned back (`&amp;` last). */
const cueText = (lines: readonly string[]) =>
  lines
    .join('\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();

function parseBlock(block: string): CaptionCue | null {
  if (SKIPPED_BLOCK.test(block.trimStart())) return null;
  const lines = block.split('\n');
  const timing = lines.find((line) => line.includes('-->'));
  if (timing === undefined) return null;
  const arrow = timing.indexOf('-->');
  const start = parseTimestamp(timing.slice(0, arrow));
  // Anything after the end time is a VTT cue setting (`align:start`), not part of the time.
  const end = parseTimestamp(timing.slice(arrow + 3).trim().split(/\s+/, 1).join(''));
  const text = cueText(lines.slice(lines.indexOf(timing) + 1));
  if (start === null || end === null || end <= start || !text) return null;
  return { start_ms: start, end_ms: end, text };
}

/**
 * Reads a WebVTT file, and SRT too (comma or dot before the milliseconds).
 * Skips the header, NOTE / STYLE / REGION blocks, cue ids and cue settings,
 * strips `<b>`/`<v Name>`-style tags, and drops cues with no text or a bad time.
 * The result is sorted by start time, which {@link activeCue} relies on.
 */
export function parseVtt(source: string): CaptionCue[] {
  const normalised = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const cues: CaptionCue[] = [];
  for (const block of normalised.split(/\n[ \t]*\n/)) {
    const cue = parseBlock(block);
    if (cue) cues.push(cue);
  }
  return cues.sort((a, b) => a.start_ms - b.start_ms);
}

const pad = (value: number, size: number) => String(value).padStart(size, '0');

function formatTimestamp(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(safe % 1000, 3)}`;
}

/** Cue text made safe for a VTT body: escaped `&` and `<`, no arrow, no blank line that would end the cue. */
const vttText = (text: string) =>
  text
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n\s*\n/g, '\n');

/** A WebVTT file for a `<track>` element (or a download), cues numbered from 1. */
export function cuesToVtt(cues: readonly CaptionCue[]): string {
  if (cues.length === 0) return 'WEBVTT\n';
  const body = cues.map((cue, index) => `${index + 1}\n${formatTimestamp(cue.start_ms)} --> ${formatTimestamp(cue.end_ms)}\n${vttText(cue.text)}`);
  return `WEBVTT\n\n${body.join('\n\n')}\n`;
}

/** The cue on screen at `ms`, or null. `cues` must be sorted by start (what {@link parseVtt} and the server return). */
export function activeCue(cues: readonly CaptionCue[], ms: number): CaptionCue | null {
  if (!Number.isFinite(ms)) return null;
  let low = 0;
  let high = cues.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if ((cues[mid] as CaptionCue).start_ms <= ms) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const cue = cues[found];
  return cue && ms < cue.end_ms ? cue : null;
}

/** The speeds the speed menu offers, slowest first. */
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/** The speed button: the next faster speed, back to the slowest after the fastest. An unknown speed resets to 1. */
export function nextPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return PLAYBACK_RATES.find((option) => option > rate) ?? PLAYBACK_RATES[0];
}

/** The `<` / `>` keys: one speed slower or faster, stopping at the ends of {@link PLAYBACK_RATES}. An unknown speed resets to 1. */
export function stepPlaybackRate(rate: number, step: 1 | -1): number {
  if (!Number.isFinite(rate)) return 1;
  if (step > 0) return PLAYBACK_RATES.find((option) => option > rate) ?? Math.max(...PLAYBACK_RATES);
  return [...PLAYBACK_RATES].reverse().find((option) => option < rate) ?? PLAYBACK_RATES[0];
}

/** A position kept inside the video. Before the length is known (NaN, 0, Infinity) only the lower bound applies. */
export function clampTime(sec: number, duration: number): number {
  const time = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  return Number.isFinite(duration) && duration > 0 ? Math.min(time, duration) : time;
}

/** Where a back / forward jump of `delta` seconds lands (use `TUTORIAL_SEEK_STEP` for the buttons and keys). */
export function seekBy(current: number, delta: number, duration: number): number {
  return clampTime((Number.isFinite(current) ? current : 0) + (Number.isFinite(delta) ? delta : 0), duration);
}

/**
 * How much of the bar to draw as loaded: the end of the buffered range the
 * playhead sits in, as a share of the video (0..1). 0 when the playhead is in
 * no loaded range or the length is unknown.
 */
export function bufferedFraction(ranges: readonly { start: number; end: number }[], duration: number, at: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const range = ranges.find((candidate) => candidate.start <= at && at <= candidate.end);
  return range ? Math.min(1, Math.max(0, range.end / duration)) : 0;
}

export type PlayerKeyAction =
  | 'toggle'
  | 'back'
  | 'forward'
  | 'volumeUp'
  | 'volumeDown'
  | 'mute'
  | 'fullscreen'
  | 'captions'
  | 'slower'
  | 'faster'
  | 'restart';

const KEY_ACTIONS: ReadonlyMap<string, PlayerKeyAction> = new Map<string, PlayerKeyAction>([
  [' ', 'toggle'],
  ['k', 'toggle'],
  ['j', 'back'],
  ['ArrowLeft', 'back'],
  ['l', 'forward'],
  ['ArrowRight', 'forward'],
  ['ArrowUp', 'volumeUp'],
  ['ArrowDown', 'volumeDown'],
  ['m', 'mute'],
  ['f', 'fullscreen'],
  ['c', 'captions'],
  ['<', 'slower'],
  ['>', 'faster'],
  ['0', 'restart'],
  ['Home', 'restart'],
]);

/** The player action a `KeyboardEvent.key` stands for, or null. Letters ignore case (Caps Lock / Shift). */
export function playerKeyAction(key: string): PlayerKeyAction | null {
  return KEY_ACTIONS.get(key.length === 1 ? key.toLowerCase() : key) ?? null;
}

/** What the captions menu has chosen: a language, or no captions. */
export type CaptionChoice = CaptionLanguage | 'off';

/**
 * Which captions to show when a video opens: the member's own choice when that
 * track exists (or "off" if they turned captions off), else the track in the
 * UI's language (`hi-IN` → `hi`), else none.
 */
export function pickCaptionLanguage(available: readonly CaptionLanguage[], preferred: CaptionChoice | null, uiLanguage: string): CaptionChoice {
  if (preferred === 'off') return 'off';
  if (preferred && available.includes(preferred)) return preferred;
  const prefix = uiLanguage.trim().toLowerCase().split(/[-_]/)[0];
  const match = available.find((language) => language === prefix);
  return match ?? 'off';
}

/** A saved captions choice read back from storage: a known language or `off`, anything else null. */
export function toCaptionChoice(value: unknown): CaptionChoice | null {
  if (value === 'off') return 'off';
  return CAPTION_LANGUAGES.find((language) => language === value) ?? null;
}

/**
 * The one-button captions control (the `c` key, the CC button on a phone):
 * each ready track in turn, then off, then the first track again. A current
 * choice whose track is gone starts over from the first track.
 */
export function nextCaptionChoice(available: readonly CaptionLanguage[], current: CaptionChoice): CaptionChoice {
  const cycle: CaptionChoice[] = [...available, 'off'];
  // `off` is always in the cycle, so the index is always in range.
  return cycle[(cycle.indexOf(current) + 1) % cycle.length] as CaptionChoice;
}

/** One caption track as the server sends it (`videoCaptions`): its language and its cues, sorted by start. */
export interface CaptionTrackLike {
  language: string;
  cues: readonly CaptionCue[];
}

/** What a player draws from a video's caption tracks. */
export interface CaptionState {
  /** Languages with at least one cue, in {@link CAPTION_LANGUAGES} order — what the CC control offers. */
  available: CaptionLanguage[];
  choice: CaptionChoice;
  /** The line on screen at the playhead; null between lines or with captions off. */
  line: string | null;
}

/**
 * The subtitles for one video at one moment: which tracks can be offered
 * (unknown languages and empty tracks are left out), which one is on
 * ({@link pickCaptionLanguage}) and the line at `ms`.
 */
export function captionState(tracks: readonly CaptionTrackLike[], preferred: CaptionChoice | null, uiLanguage: string, ms: number): CaptionState {
  const usable = tracks.filter((track) => track.cues.length > 0);
  const available = CAPTION_LANGUAGES.filter((language) => usable.some((track) => track.language === language));
  const choice = pickCaptionLanguage(available, preferred, uiLanguage);
  const track = usable.find((candidate) => candidate.language === choice);
  return { available, choice, line: track ? (activeCue(track.cues, ms)?.text ?? null) : null };
}

/** The playlist header (Done / Remaining / Total) and the Next / Previous targets. */
export interface PlaylistProgress {
  /** Position of the current video, or -1 when none (or an unknown one) is playing. */
  index: number;
  total: number;
  done: number;
  remaining: number;
  nextId: string | null;
  prevId: string | null;
}

/** Where the member is in a playlist. With nothing playing, "Next" is the first video. */
export function playlistProgress(ids: readonly string[], watched: ReadonlySet<string>, currentId: string | null): PlaylistProgress {
  const total = ids.length;
  const done = ids.filter((id) => watched.has(id)).length;
  const index = currentId === null ? -1 : ids.indexOf(currentId);
  return {
    index,
    total,
    done,
    remaining: total - done,
    nextId: ids[index + 1] ?? null,
    prevId: ids[index - 1] ?? null,
  };
}

/** A named point in a video, as a Learning's `chapters` lists them. */
export interface VideoChapterLike {
  start_sec: number;
  title: string;
}

/**
 * The chapter the playhead is in: the last one that has started by `position`
 * seconds, or -1 before the first one starts (or with none, or no position).
 * `chapters` must be sorted by start, as the server returns them.
 */
export function activeChapterIndex(chapters: readonly VideoChapterLike[], position: number): number {
  if (!Number.isFinite(position)) return -1;
  let found = -1;
  chapters.forEach((chapter, index) => {
    if (chapter.start_sec <= position) found = index;
  });
  return found;
}
