import { containBox } from '../recordings/simulatorShape';
import { contentLength, toContentTimes, type Timeline, type TimelineClip } from './simulatorTimeline';

/**
 * The first cut of a recording, made from what was recorded about it: where
 * nothing changed, where somebody pressed, where a chapter began. No guess is
 * made from the picture, and nothing here needs an AI provider.
 */

export interface RecordedFacts {
  recording_id: string;
  duration_ms: number;
  width: number;
  height: number;
  idle: readonly { start_ms: number; end_ms: number }[];
  interactions: readonly { at_ms: number; type: string; x: number; y: number }[];
  markers: readonly { at_ms: number; label: string }[];
}

export interface AutoEditOptions {
  remove_idle: boolean;
  zoom_on_actions: boolean;
  chapters: boolean;
}

/** What is left of a wait once it is cut, so a screen still has time to settle. */
const KEEP_MS = 450;
const MIN_CUT_MS = 900;
const ZOOM_BEFORE_MS = 250;
const ZOOM_AFTER_MS = 1500;
const ZOOM_SCALE = 1.35;
const MIN_ZOOM_MS = 300;
const TITLE_MS = 2200;

const clipOf = (recording_id: string, start_ms: number, end_ms: number, index: number): TimelineClip => ({
  id: `c${index + 1}`,
  recording_id,
  start_ms,
  end_ms,
  speed: 1,
  volume: 1,
  fit: 'CONTAIN',
  frame: 'NONE',
  transition: 'NONE',
  transition_ms: 0,
  crop: null,
});

/** The recording in pieces, with every long wait shortened. */
export function clipsWithoutIdle(facts: RecordedFacts): TimelineClip[] {
  const cuts = facts.idle
    .map(({ start_ms, end_ms }) => ({ from: start_ms + KEEP_MS, to: end_ms - KEEP_MS }))
    .filter(({ from, to }) => to - from >= MIN_CUT_MS)
    .sort((a, b) => a.from - b.from);
  const pieces: { start: number; end: number }[] = [];
  let at = 0;
  for (const { from, to } of cuts) {
    if (from > at) pieces.push({ start: at, end: from });
    at = Math.max(at, to);
  }
  if (facts.duration_ms > at) pieces.push({ start: at, end: facts.duration_ms });
  return pieces.map(({ start, end }, index) => clipOf(facts.recording_id, start, end, index));
}

/** A zoom around every press, one zoom for presses that follow each other closely. */
export function zoomsFor(facts: RecordedFacts, clips: readonly TimelineClip[], video: Pick<Timeline, 'width' | 'height'>): Timeline['zooms'] {
  const length = contentLength({ clips: [...clips] });
  const box = containBox(facts, video);
  const presses = facts.interactions
    .filter((entry) => entry.type === 'CLICK')
    .flatMap((entry) => toContentTimes(clips, facts.recording_id, entry.at_ms).map((at) => ({ at, x: box.left + entry.x * box.width, y: box.top + entry.y * box.height })))
    .sort((a, b) => a.at - b.at);
  const zooms: Timeline['zooms'] = [];
  for (const press of presses) {
    const start_ms = Math.max(0, press.at - ZOOM_BEFORE_MS);
    const end_ms = Math.min(length, press.at + ZOOM_AFTER_MS);
    const last = zooms.at(-1);
    if (last && start_ms - last.start_ms < MIN_ZOOM_MS) {
      // Almost the same moment: one zoom covers both.
      last.end_ms = end_ms;
    } else if (end_ms - start_ms >= MIN_ZOOM_MS) {
      if (last) last.end_ms = Math.min(last.end_ms, start_ms);
      zooms.push({ id: `z${zooms.length + 1}`, start_ms, end_ms, x: press.x, y: press.y, scale: ZOOM_SCALE });
    }
  }
  return zooms;
}

function chaptersFor(facts: RecordedFacts, clips: readonly TimelineClip[]): Pick<Timeline, 'texts' | 'markers'> {
  const length = contentLength({ clips: [...clips] });
  const markers = facts.markers
    .flatMap((marker) => toContentTimes(clips, facts.recording_id, marker.at_ms).slice(0, 1).map((at_ms) => ({ at_ms, label: marker.label })))
    .sort((a, b) => a.at_ms - b.at_ms);
  const texts = markers.map((marker, index) => ({
    id: `t${index + 1}`,
    start_ms: marker.at_ms,
    end_ms: Math.min(length, marker.at_ms + TITLE_MS),
    text: marker.label,
    position: 'TOP' as const,
    style: 'TITLE' as const,
    animation: 'SLIDE_UP' as const,
  }));
  return { texts, markers };
}

type Cut = Pick<Timeline, 'clips' | 'zooms' | 'texts' | 'markers'>;

/** One recording's own cut, beginning at `at` in the content. */
function cutOf(facts: RecordedFacts, at: number, options: AutoEditOptions, video: Pick<Timeline, 'width' | 'height'>): Cut {
  const later = <T extends { start_ms: number; end_ms: number }>(entry: T): T => ({ ...entry, start_ms: entry.start_ms + at, end_ms: entry.end_ms + at });
  const clips = options.remove_idle ? clipsWithoutIdle(facts) : [clipOf(facts.recording_id, 0, facts.duration_ms, 0)];
  const { texts, markers } = chaptersFor(facts, clips);
  return { clips, zooms: zoomsFor(facts, clips, video).map(later), texts: texts.map(later), markers: markers.map((marker) => ({ ...marker, at_ms: marker.at_ms + at })) };
}

const numbered = <T extends { id: string }>(entries: readonly T[], letter: string): T[] => entries.map((entry, index) => ({ ...entry, id: `${letter}${index + 1}` }));

/** A whole first timeline, one recording after another. What somebody already added by hand (audio, captions, brand) is kept. */
export function autoEdit(current: Timeline, recorded: readonly RecordedFacts[], options: AutoEditOptions): Timeline {
  const cut: Cut = { clips: [], zooms: [], texts: [], markers: [] };
  for (const facts of recorded) {
    const next = cutOf(facts, contentLength(cut), options, current);
    cut.clips.push(...next.clips);
    cut.zooms.push(...next.zooms);
    cut.texts.push(...next.texts);
    cut.markers.push(...next.markers);
  }
  return {
    ...current,
    clips: numbered(cut.clips, 'c'),
    zooms: options.zoom_on_actions ? numbered(cut.zooms, 'z') : current.zooms,
    texts: options.chapters ? numbered(cut.texts, 't') : current.texts,
    markers: options.chapters ? cut.markers : current.markers,
  };
}
