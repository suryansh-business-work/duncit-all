import { contentLength, placeClips, type Timeline } from '../../../composition/timeline';
import { spanOf, type Selection } from '../edits';

/** How the timeline is drawn. Zoom is pixels for each second of content. */
export const ZOOM = { min: 10, max: 240, start: 60, step: 10 } as const;

export const LABEL_WIDTH = 104;
export const RULER_HEIGHT = 28;
export const LANE_HEIGHT = 30;
/** Room after the end, so the last edge can be pulled out. */
export const END_ROOM = 160;
/** How near an edge must come to a moment to be drawn to it. */
const SNAP_PX = 8;
/** A thing too short to see can still be grabbed. */
export const MIN_BLOCK_PX = 12;

export const msToPx = (ms: number, zoom: number): number => (ms / 1000) * zoom;
export const pxToMs = (px: number, zoom: number): number => Math.round((px / zoom) * 1000);

/** Seconds between two labels of the ruler, so they never touch. */
export const tickSeconds = (zoom: number): number => [1, 2, 5, 10, 15, 30].find((step) => step * zoom >= 64) ?? 60;

/** Every moment an edge may be drawn to: the ends of everything else, the markers and the two ends of the content. */
export function snapTargets(timeline: Timeline, moving: Selection): number[] {
  const own = spanOf(timeline, moving);
  const spans = [...timeline.texts, ...timeline.zooms, ...timeline.blurs, ...timeline.images, ...timeline.captions.cues];
  const moments = [
    0,
    contentLength(timeline),
    ...placeClips(timeline.clips).map((placed) => placed.from_ms),
    ...spans.flatMap((span) => [span.start_ms, span.end_ms]),
    ...timeline.audio.flatMap((sound) => [sound.start_ms, sound.start_ms + sound.duration_ms]),
    ...timeline.markers.map((marker) => marker.at_ms),
  ];
  return moments.filter((ms) => ms !== own?.start_ms && ms !== own?.end_ms);
}

/** The nearest moment within reach, or the same one when there is none. */
export function snap(ms: number, targets: readonly number[], zoom: number): number {
  const reach = pxToMs(SNAP_PX, zoom);
  const near = targets.filter((target) => Math.abs(target - ms) <= reach).sort((a, b) => Math.abs(a - ms) - Math.abs(b - ms));
  return near.at(0) ?? ms;
}
