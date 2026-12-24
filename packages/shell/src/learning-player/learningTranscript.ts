/** The transcript panel's logic: which lines match a search, which line is being said, and where a match sits in its line. */
import { activeCue, type CaptionCue, type CaptionTrackLike } from '@duncit/utils';
import { languageCode } from './learningSource';

/** The indexes of the cues that contain `query` (any case); every index when the search is empty. */
export function matchingCues(cues: readonly CaptionCue[], query: string): number[] {
  const needle = query.trim().toLowerCase();
  const all = cues.map((_, index) => index);
  return needle ? all.filter((index) => (cues[index] as CaptionCue).text.toLowerCase().includes(needle)) : all;
}

/** The index of the cue being said at `ms`, or -1 between lines. */
export function activeCueIndex(cues: readonly CaptionCue[], ms: number): number {
  const cue = activeCue(cues, ms);
  return cue ? cues.indexOf(cue) : -1;
}

export interface TextPart {
  text: string;
  match: boolean;
}

/** A line cut into the parts that match the search and the parts between, so the match can be marked. */
export function splitMatches(text: string, query: string): TextPart[] {
  const needle = query.trim();
  if (!needle) return [{ text, match: false }];
  const parts: TextPart[] = [];
  let from = 0;
  // Searched on the text itself (not a lower-cased copy), so a letter whose lower case is longer cannot shift the marks.
  for (const found of text.matchAll(new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'))) {
    if (found.index > from) parts.push({ text: text.slice(from, found.index), match: false });
    parts.push({ text: found[0], match: true });
    from = found.index + found[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

/**
 * Scrolls a transcript's own list (never the page) so the row being said is in
 * view, in the middle of it. A row already in view does not move it.
 */
export function scrollRowIntoList(list: Pick<HTMLElement, 'scrollTop' | 'clientHeight'>, row: Pick<HTMLElement, 'offsetTop' | 'offsetHeight'>): void {
  const bottom = row.offsetTop + row.offsetHeight;
  if (row.offsetTop >= list.scrollTop && bottom <= list.scrollTop + list.clientHeight) return;
  list.scrollTop = Math.max(0, row.offsetTop - (list.clientHeight - row.offsetHeight) / 2);
}

/**
 * The lines the transcript shows: the track the subtitles are on, else the one
 * in the language being watched, else the first there is. The transcript does
 * not go blank because the viewer turned the subtitles off.
 */
export function transcriptCues(tracks: readonly CaptionTrackLike[], shown: readonly CaptionCue[], language: string): readonly CaptionCue[] {
  if (shown.length > 0) return shown;
  const own = tracks.find((track) => languageCode(track.language) === language) ?? tracks[0];
  return own?.cues ?? [];
}
