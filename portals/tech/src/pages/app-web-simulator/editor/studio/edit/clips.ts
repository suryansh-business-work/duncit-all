import { clipLength, placeClips, type PlacedClip, type Timeline, type TimelineClip, type TimelineCrop } from '../../../composition/timeline';
import { LIMITS, MIN_ITEM_MS, clamp, cut, fitContent, grow, nextId, ripple, stretch, type Edge, type Media, type Stretch, type TimeMap } from './time';

/**
 * Cutting and arranging the recordings. Every function returns a new timeline,
 * or the same one when there was nothing to do. The recordings themselves are
 * never changed: a clip only says which part of one plays.
 */

export const WHOLE_PICTURE: TimelineCrop = { x: 0, y: 0, width: 1, height: 1 };

export const SPEED = { min: 0.25, max: 4 } as const;

const placeOf = (timeline: Timeline, id: string): PlacedClip | undefined => placeClips(timeline.clips).find((placed) => placed.clip.id === id);

const withClip = (timeline: Timeline, next: TimelineClip): Timeline => ({
  ...timeline,
  clips: timeline.clips.map((clip) => (clip.id === next.id ? next : clip)),
});

/** The clip playing at a moment; at the very end, the last one. */
export function clipAt(timeline: Timeline, ms: number): PlacedClip | undefined {
  const placed = placeClips(timeline.clips);
  return placed.find((entry) => ms >= entry.from_ms && ms < entry.from_ms + entry.length_ms) ?? placed.at(-1);
}

/** Cuts the clip under a moment in two there. Nothing else moves. */
export function splitAt(timeline: Timeline, ms: number): Timeline {
  const placed = clipAt(timeline, ms);
  if (!placed || timeline.clips.length >= LIMITS.clips) return timeline;
  const { clip, from_ms } = placed;
  const at = Math.round(clip.start_ms + (ms - from_ms) * clip.speed);
  if (at - clip.start_ms < MIN_ITEM_MS || clip.end_ms - at < MIN_ITEM_MS) return timeline;
  const second: TimelineClip = { ...clip, id: nextId(timeline.clips, 'c'), start_ms: at, transition: 'NONE', transition_ms: 0 };
  const clips = timeline.clips.flatMap((entry) => (entry.id === clip.id ? [{ ...clip, end_ms: at }, second] : [entry]));
  return fitContent({ ...timeline, clips });
}

/** Takes a clip out; what played after it, and what was laid over that, moves up. */
export function removeClip(timeline: Timeline, id: string): Timeline {
  const placed = placeOf(timeline, id);
  if (!placed) return timeline;
  const clips = timeline.clips.filter((clip) => clip.id !== id);
  return ripple({ ...timeline, clips }, cut(placed.from_ms, placed.from_ms + placed.length_ms));
}

/** A whole recording as a clip, after one clip or at the end. */
export function addClip(
  timeline: Timeline,
  recording: Readonly<{ id: string; duration_ms: number }>,
  afterId: string | null,
): { timeline: Timeline; id: string } | null {
  if (timeline.clips.length >= LIMITS.clips || recording.duration_ms < MIN_ITEM_MS) return null;
  const id = nextId(timeline.clips, 'c');
  const after = timeline.clips.findIndex((clip) => clip.id === afterId);
  const at = after < 0 ? timeline.clips.length : after + 1;
  const clip: TimelineClip = {
    id,
    recording_id: recording.id,
    start_ms: 0,
    end_ms: recording.duration_ms,
    speed: 1,
    volume: 1,
    fit: 'CONTAIN',
    frame: 'NONE',
    transition: 'NONE',
    transition_ms: 0,
    crop: null,
  };
  const from = timeline.clips.slice(0, at).reduce((total, entry) => total + clipLength(entry), 0);
  const clips = [...timeline.clips.slice(0, at), clip, ...timeline.clips.slice(at)];
  return { timeline: ripple({ ...timeline, clips }, grow(from, recording.duration_ms)), id };
}

/**
 * Puts a clip somewhere else in the order. What is drawn over it (titles,
 * zooms, blurs, pictures, markers) goes with it; sounds and captions stay where
 * they are, because they follow the voice and not the picture.
 */
export function moveClip(timeline: Timeline, id: string, toIndex: number): Timeline {
  const fromIndex = timeline.clips.findIndex((clip) => clip.id === id);
  const target = clamp(toIndex, 0, timeline.clips.length - 1);
  if (fromIndex < 0 || fromIndex === target) return timeline;
  const clips = [...timeline.clips];
  clips.splice(target, 0, ...clips.splice(fromIndex, 1));
  const before = placeClips(timeline.clips);
  const after = new Map(placeClips(clips).map((placed) => [placed.clip.id, placed.from_ms]));
  const shiftAt = (ms: number): number => {
    const home = before.find((placed) => ms >= placed.from_ms && ms < placed.from_ms + placed.length_ms);
    return home ? Number(after.get(home.clip.id)) - home.from_ms : 0;
  };
  const carry = <S extends Stretch>(spans: readonly S[]): S[] =>
    spans.map((span) => ({ ...span, start_ms: span.start_ms + shiftAt(span.start_ms), end_ms: span.end_ms + shiftAt(span.start_ms) }));
  const markers = timeline.markers.map((marker) => ({ ...marker, at_ms: marker.at_ms + shiftAt(marker.at_ms) }));
  return fitContent({
    ...timeline,
    clips,
    texts: carry(timeline.texts),
    zooms: carry(timeline.zooms),
    blurs: carry(timeline.blurs),
    images: carry(timeline.images),
    markers: [...markers].sort((a, b) => a.at_ms - b.at_ms),
  });
}

/** Puts a clip where its middle was dropped. */
export function moveClipTo(timeline: Timeline, id: string, ms: number): Timeline {
  const placed = placeOf(timeline, id);
  if (!placed) return timeline;
  const middle = ms + placed.length_ms / 2;
  const others = placeClips(timeline.clips).filter((entry) => entry.clip.id !== id);
  return moveClip(timeline, id, others.filter((entry) => entry.from_ms + entry.length_ms / 2 < middle).length);
}

/** One place earlier (-1) or later (1) in the order. */
export function stepClip(timeline: Timeline, id: string, by: number): Timeline {
  return moveClip(timeline, id, timeline.clips.findIndex((clip) => clip.id === id) + by);
}

/** The next clip, when it carries straight on from this one in the same recording at the same speed. */
export function nextPart(timeline: Timeline, id: string): TimelineClip | null {
  const index = timeline.clips.findIndex((clip) => clip.id === id);
  if (index < 0) return null;
  const clip = timeline.clips[index];
  const next = timeline.clips.at(index + 1);
  const joins = next?.recording_id === clip.recording_id && next.start_ms === clip.end_ms && next.speed === clip.speed;
  return joins ? next : null;
}

/** Joins a clip and the part that carries on from it, with the first one's look. */
export function mergeWithNext(timeline: Timeline, id: string): Timeline {
  const next = nextPart(timeline, id);
  if (!next) return timeline;
  const clips = timeline.clips.filter((clip) => clip.id !== next.id).map((clip) => (clip.id === id ? { ...clip, end_ms: next.end_ms } : clip));
  return fitContent({ ...timeline, clips });
}

/** What a change of a clip's length does to what is laid over it, at one of its ends. */
function edgeMap(placed: PlacedClip, length: number, edge: Edge): TimeMap {
  const { from_ms, length_ms } = placed;
  const by = length - length_ms;
  if (edge === 'start') return by < 0 ? cut(from_ms, from_ms - by) : grow(from_ms, by);
  return by < 0 ? cut(from_ms + length, from_ms + length_ms) : grow(from_ms + length_ms, by);
}

/** Moves one end of the part of the recording that plays. */
export function trimClip(timeline: Timeline, media: Media, id: string, edge: Edge, sourceMs: number): Timeline {
  const placed = placeOf(timeline, id);
  if (!placed) return timeline;
  const { clip } = placed;
  const whole = media.recordings.get(clip.recording_id) ?? clip.end_ms;
  const at = Math.round(sourceMs);
  const next: TimelineClip =
    edge === 'start'
      ? { ...clip, start_ms: clamp(at, 0, clip.end_ms - MIN_ITEM_MS) }
      : { ...clip, end_ms: clamp(at, clip.start_ms + MIN_ITEM_MS, whole) };
  if (next.start_ms === clip.start_ms && next.end_ms === clip.end_ms) return timeline;
  return ripple(withClip(timeline, next), edgeMap(placed, clipLength(next), edge));
}

export function setSpeed(timeline: Timeline, id: string, speed: number): Timeline {
  const placed = placeOf(timeline, id);
  if (!placed) return timeline;
  const next = { ...placed.clip, speed: clamp(speed, SPEED.min, SPEED.max) };
  const { from_ms, length_ms } = placed;
  return ripple(withClip(timeline, next), stretch(from_ms, from_ms + length_ms, from_ms + clipLength(next)));
}

/** A region that does not reach past the edge of the picture. */
export function insidePicture<B extends TimelineCrop>(box: B): B {
  return { ...box, width: Math.min(box.width, 1 - box.x), height: Math.min(box.height, 1 - box.y) };
}

/** The clip's own settings: which part plays, how fast and loud, how it sits, what is around it and how it comes in. */
export function patchClip(timeline: Timeline, media: Media, id: string, patch: Partial<TimelineClip>): Timeline {
  const { start_ms, end_ms, speed, crop, ...look } = patch;
  let next = timeline;
  if (start_ms !== undefined) next = trimClip(next, media, id, 'start', start_ms);
  if (end_ms !== undefined) next = trimClip(next, media, id, 'end', end_ms);
  if (speed !== undefined) next = setSpeed(next, id, speed);
  const clip = next.clips.find((entry) => entry.id === id);
  if (!clip) return timeline;
  const region = crop === undefined ? clip.crop : crop && insidePicture(crop);
  return withClip(next, { ...clip, ...look, crop: region });
}
