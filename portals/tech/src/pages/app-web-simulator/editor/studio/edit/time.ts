import { contentLength, type Timeline } from '../../../composition/timeline';

/** The most of each thing a video may hold; the server keeps no more than this. */
export const LIMITS = { clips: 80, texts: 60, zooms: 60, blurs: 40, audio: 60, images: 20, cues: 400, markers: 60 } as const;

/** The shortest anything on the timeline may be. */
export const MIN_ITEM_MS = 100;

export type Edge = 'start' | 'end';

export interface Stretch {
  start_ms: number;
  end_ms: number;
}

/** What the project has, and how long each of it is. An asset of unknown length is 0. */
export interface Media {
  recordings: ReadonlyMap<string, number>;
  assets: ReadonlyMap<string, number>;
}

export const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/** Where a moment of the old content is in the new one. Starts and ends may move differently at the same moment. */
export interface TimeMap {
  start: (ms: number) => number;
  end: (ms: number) => number;
}

const both = (map: (ms: number) => number): TimeMap => ({ start: map, end: map });

/** The content between two moments is gone; what followed moves up. */
export const cut = (from: number, to: number): TimeMap => both((ms) => (ms <= from ? ms : Math.max(from, ms - (to - from))));

/** New content at a moment: what began there or later moves back, what ended there stays. */
export const grow = (at: number, by: number): TimeMap => ({
  start: (ms) => (ms < at ? ms : ms + by),
  end: (ms) => (ms <= at ? ms : ms + by),
});

/** A stretch of the content takes another length, and everything in it keeps its share of the way through. */
export const stretch = (from: number, oldEnd: number, newEnd: number): TimeMap =>
  both((ms) => {
    if (ms <= from) return ms;
    if (ms >= oldEnd) return ms + newEnd - oldEnd;
    return Math.round(from + ((ms - from) * (newEnd - from)) / (oldEnd - from));
  });

function fitSpans<S extends Stretch>(spans: readonly S[], length: number): S[] {
  return spans.map((span) => ({ ...span, end_ms: Math.min(span.end_ms, length) })).filter((span) => span.end_ms > span.start_ms);
}

/** Everything laid over the content kept inside it; what no longer has a place is dropped. */
export function fitContent(timeline: Timeline): Timeline {
  const length = contentLength(timeline);
  return {
    ...timeline,
    texts: fitSpans(timeline.texts, length),
    zooms: fitSpans(timeline.zooms, length),
    blurs: fitSpans(timeline.blurs, length),
    images: fitSpans(timeline.images, length),
    audio: timeline.audio
      .filter((sound) => sound.start_ms < length)
      .map((sound) => ({ ...sound, duration_ms: Math.min(sound.duration_ms, length - sound.start_ms) })),
    captions: { ...timeline.captions, cues: fitSpans(timeline.captions.cues, length) },
    markers: timeline.markers.filter((marker) => marker.at_ms <= length),
  };
}

/** The same overlays at their moments in changed content. A sound keeps its length: cutting a picture does not cut a voice. */
export function ripple(timeline: Timeline, map: TimeMap): Timeline {
  const move = <S extends Stretch>(spans: readonly S[]): S[] =>
    spans.map((span) => ({ ...span, start_ms: map.start(span.start_ms), end_ms: map.end(span.end_ms) }));
  return fitContent({
    ...timeline,
    texts: move(timeline.texts),
    zooms: move(timeline.zooms),
    blurs: move(timeline.blurs),
    images: move(timeline.images),
    audio: timeline.audio.map((sound) => ({ ...sound, start_ms: map.start(sound.start_ms) })),
    captions: { ...timeline.captions, cues: move(timeline.captions.cues) },
    markers: timeline.markers.map((marker) => ({ ...marker, at_ms: map.start(marker.at_ms) })),
  });
}

/** An id no other row of a list has: t1, t2, … */
export function nextId(rows: readonly { id: string }[], prefix: string): string {
  const taken = new Set(rows.map((row) => row.id));
  let number = rows.length + 1;
  while (taken.has(`${prefix}${number}`)) number += 1;
  return `${prefix}${number}`;
}
