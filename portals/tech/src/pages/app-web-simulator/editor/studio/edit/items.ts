import { clipLength, contentLength, placeClips, type Timeline, type TimelineAudio, type TimelineCue } from '../../../composition/timeline';
import { insidePicture, moveClipTo, patchClip, removeClip, stepClip, trimClip } from './clips';
import { LIMITS, MIN_ITEM_MS, clamp, nextId, type Edge, type Media, type Stretch } from './time';

/** Everything on the timeline that can be selected. Captions and markers have no id of their own: theirs is their place in order. */
export type ItemKind = 'clip' | 'text' | 'zoom' | 'blur' | 'image' | 'audio' | 'caption' | 'marker';

export interface Selection {
  kind: ItemKind;
  id: string;
}

export interface Added {
  timeline: Timeline;
  selection: Selection;
}

interface Room {
  min: number;
  max: number;
}

const LIST = { text: 'texts', zoom: 'zooms', blur: 'blurs', image: 'images' } as const;
type OverlayKind = keyof typeof LIST;

interface OverlayRow extends Stretch {
  id: string;
}

const isOverlay = (kind: ItemKind): kind is OverlayKind => kind in LIST;

const overlays = (timeline: Timeline, kind: OverlayKind): readonly OverlayRow[] => timeline[LIST[kind]];

const withOverlays = (timeline: Timeline, kind: OverlayKind, rows: readonly OverlayRow[]): Timeline => ({ ...timeline, [LIST[kind]]: rows });

const withCues = (timeline: Timeline, cues: TimelineCue[]): Timeline => ({ ...timeline, captions: { ...timeline.captions, cues } });

/** The room one caption has: from the end of the one before it to the start of the one after. */
function cueRoom(timeline: Timeline, index: number): Room {
  const { cues } = timeline.captions;
  return { min: cues[index - 1]?.end_ms ?? 0, max: cues.at(index + 1)?.start_ms ?? contentLength(timeline) };
}

function markerRoom(timeline: Timeline, index: number): Room {
  const { markers } = timeline;
  return { min: markers[index - 1]?.at_ms ?? 0, max: markers.at(index + 1)?.at_ms ?? contentLength(timeline) };
}

function clipSpan(timeline: Timeline, id: string): Stretch | null {
  const placed = placeClips(timeline.clips).find((entry) => entry.clip.id === id);
  return placed ? { start_ms: placed.from_ms, end_ms: placed.from_ms + placed.length_ms } : null;
}

const soundOf = (timeline: Timeline, id: string): TimelineAudio | undefined => timeline.audio.find((entry) => entry.id === id);

/** Where something is on the timeline; null when it is not there any more. */
export function spanOf(timeline: Timeline, { kind, id }: Selection): Stretch | null {
  if (kind === 'clip') return clipSpan(timeline, id);
  if (kind === 'audio') {
    const sound = soundOf(timeline, id);
    return sound ? { start_ms: sound.start_ms, end_ms: sound.start_ms + sound.duration_ms } : null;
  }
  if (kind === 'marker') {
    const marker = timeline.markers.at(Number(id));
    return marker ? { start_ms: marker.at_ms, end_ms: marker.at_ms } : null;
  }
  const row = isOverlay(kind) ? overlays(timeline, kind).find((entry) => entry.id === id) : timeline.captions.cues.at(Number(id));
  return row ? { start_ms: row.start_ms, end_ms: row.end_ms } : null;
}

/** What is left of a sound from where it begins; without end when its length is not known. */
function soundLeft(media: Media, sound: Pick<TimelineAudio, 'asset_id' | 'offset_ms'>): number {
  const whole = media.assets.get(sound.asset_id) ?? 0;
  return whole > 0 ? Math.max(MIN_ITEM_MS, whole - sound.offset_ms) : Number.MAX_SAFE_INTEGER;
}

function clipRange(timeline: Timeline, media: Media, id: string, edge: Edge): Room {
  const clip = timeline.clips.find((entry) => entry.id === id);
  const span = clipSpan(timeline, id);
  if (!clip || !span) return { min: 0, max: 0 };
  const least = Math.ceil(MIN_ITEM_MS / clip.speed);
  if (edge === 'start') return { min: span.end_ms - clipLength({ ...clip, start_ms: 0 }), max: span.end_ms - least };
  const end_ms = media.recordings.get(clip.recording_id) ?? clip.end_ms;
  return { min: span.start_ms + least, max: span.start_ms + clipLength({ ...clip, end_ms }) };
}

function soundRange(timeline: Timeline, media: Media, id: string, edge: Edge): Room {
  const sound = soundOf(timeline, id);
  if (!sound) return { min: 0, max: 0 };
  const end = sound.start_ms + sound.duration_ms;
  if (edge === 'start') return { min: Math.max(0, sound.start_ms - sound.offset_ms), max: end - MIN_ITEM_MS };
  return { min: sound.start_ms + MIN_ITEM_MS, max: Math.min(contentLength(timeline), sound.start_ms + soundLeft(media, sound)) };
}

/** How far each end of something can be pulled, in content time. */
export function rangeOf(timeline: Timeline, media: Media, selection: Selection, edge: Edge): Room {
  if (selection.kind === 'clip') return clipRange(timeline, media, selection.id, edge);
  if (selection.kind === 'audio') return soundRange(timeline, media, selection.id, edge);
  const span = spanOf(timeline, selection);
  if (!span) return { min: 0, max: 0 };
  const room = selection.kind === 'caption' ? cueRoom(timeline, Number(selection.id)) : { min: 0, max: contentLength(timeline) };
  return edge === 'start' ? { min: room.min, max: span.end_ms - MIN_ITEM_MS } : { min: span.start_ms + MIN_ITEM_MS, max: room.max };
}

function keepSpan<S extends Stretch>(span: S, room: Room): S {
  const start_ms = clamp(Math.round(span.start_ms), room.min, room.max - MIN_ITEM_MS);
  return { ...span, start_ms, end_ms: clamp(Math.round(span.end_ms), start_ms + MIN_ITEM_MS, room.max) };
}

function keepSound(sound: TimelineAudio, media: Media, length: number): TimelineAudio {
  const start_ms = clamp(Math.round(sound.start_ms), 0, length - MIN_ITEM_MS);
  const whole = media.assets.get(sound.asset_id) ?? 0;
  const offset_ms = whole > 0 ? clamp(Math.round(sound.offset_ms), 0, whole - MIN_ITEM_MS) : sound.offset_ms;
  const longest = Math.min(length - start_ms, soundLeft(media, { asset_id: sound.asset_id, offset_ms }));
  return { ...sound, start_ms, offset_ms, duration_ms: clamp(Math.round(sound.duration_ms), MIN_ITEM_MS, longest) };
}

/** The same list with one row changed. */
const change = <T>(rows: readonly T[], at: (row: T, index: number) => boolean, next: (row: T) => T): T[] =>
  rows.map((row, index) => (at(row, index) ? next(row) : row));

function patchOverlay(timeline: Timeline, kind: OverlayKind, id: string, patch: object): Timeline {
  const room = { min: 0, max: contentLength(timeline) };
  const next = withOverlays(timeline, kind, change(overlays(timeline, kind), (row) => row.id === id, (row) => keepSpan({ ...row, ...patch }, room)));
  return kind === 'blur' ? { ...next, blurs: next.blurs.map(insidePicture) } : next;
}

/** Changes the settings of one thing, kept within what is possible. */
export function patchItem(timeline: Timeline, media: Media, { kind, id }: Selection, patch: object): Timeline {
  const place = Number(id);
  switch (kind) {
    case 'clip':
      return patchClip(timeline, media, id, patch);
    case 'audio': {
      const length = contentLength(timeline);
      return { ...timeline, audio: change(timeline.audio, (row) => row.id === id, (row) => keepSound({ ...row, ...patch }, media, length)) };
    }
    case 'caption':
      return withCues(timeline, change(timeline.captions.cues, (_row, index) => index === place, (row) => keepSpan({ ...row, ...patch }, cueRoom(timeline, place))));
    case 'marker': {
      const room = markerRoom(timeline, place);
      const keep = (row: Timeline['markers'][number]) => ({ ...row, at_ms: clamp(Math.round(row.at_ms), room.min, room.max) });
      return { ...timeline, markers: change(timeline.markers, (_row, index) => index === place, (row) => keep({ ...row, ...patch })) };
    }
    default:
      return patchOverlay(timeline, kind, id, patch);
  }
}

/** Moves something to begin at another moment, the same length as before. A clip changes its place in the order instead. */
export function moveItem(timeline: Timeline, media: Media, selection: Selection, ms: number): Timeline {
  const { kind, id } = selection;
  const span = spanOf(timeline, selection);
  if (!span) return timeline;
  if (kind === 'clip') return moveClipTo(timeline, id, ms);
  if (kind === 'marker') return patchItem(timeline, media, selection, { at_ms: ms });
  const room = kind === 'caption' ? cueRoom(timeline, Number(id)) : { min: 0, max: contentLength(timeline) };
  const size = span.end_ms - span.start_ms;
  const start_ms = clamp(Math.round(ms), room.min, room.max - size);
  return patchItem(timeline, media, selection, kind === 'audio' ? { start_ms } : { start_ms, end_ms: start_ms + size });
}

/** Moves something a little; a clip, one place in the order. */
export function nudgeItem(timeline: Timeline, media: Media, selection: Selection, byMs: number): Timeline {
  if (selection.kind === 'clip') return stepClip(timeline, selection.id, Math.sign(byMs));
  const span = spanOf(timeline, selection);
  return span ? moveItem(timeline, media, selection, span.start_ms + byMs) : timeline;
}

/** A pull in content time, as a pull in the recording's own. */
function resizeClip(timeline: Timeline, media: Media, id: string, edge: Edge, at: number): Timeline {
  const clip = timeline.clips.find((entry) => entry.id === id);
  const span = clipSpan(timeline, id);
  if (!clip || !span) return timeline;
  const sourceMs = edge === 'start' ? clip.start_ms + (at - span.start_ms) * clip.speed : clip.end_ms + (at - span.end_ms) * clip.speed;
  return trimClip(timeline, media, id, edge, sourceMs);
}

/** Pulling the start of a sound begins it later in the sound too, so what is heard at each moment stays the same. */
function resizeSound(timeline: Timeline, media: Media, id: string, edge: Edge, at: number): Timeline {
  const sound = soundOf(timeline, id);
  if (!sound) return timeline;
  const later = at - sound.start_ms;
  const patch = edge === 'start' ? { start_ms: at, offset_ms: sound.offset_ms + later, duration_ms: sound.duration_ms - later } : { duration_ms: later };
  return patchItem(timeline, media, { kind: 'audio', id }, patch);
}

/** Pulls one end of something to a moment. */
export function resizeItem(timeline: Timeline, media: Media, selection: Selection, edge: Edge, ms: number): Timeline {
  const { min, max } = rangeOf(timeline, media, selection, edge);
  const at = clamp(Math.round(ms), min, max);
  if (selection.kind === 'clip') return resizeClip(timeline, media, selection.id, edge, at);
  if (selection.kind === 'audio') return resizeSound(timeline, media, selection.id, edge, at);
  return patchItem(timeline, media, selection, edge === 'start' ? { start_ms: at } : { end_ms: at });
}

export function removeItem(timeline: Timeline, { kind, id }: Selection): Timeline {
  const place = Number(id);
  if (kind === 'clip') return removeClip(timeline, id);
  if (kind === 'audio') return { ...timeline, audio: timeline.audio.filter((sound) => sound.id !== id) };
  if (kind === 'caption') return withCues(timeline, timeline.captions.cues.filter((_cue, index) => index !== place));
  if (kind === 'marker') return { ...timeline, markers: timeline.markers.filter((_marker, index) => index !== place) };
  return withOverlays(timeline, kind, overlays(timeline, kind).filter((row) => row.id !== id));
}

const DEFAULT_MS = { text: 2500, zoom: 1800, blur: 3000, image: 3000, caption: 2000, audio: 60_000 } as const;

/** A new stretch beginning at a moment, inside the content; null when there is no content to lay it over. */
function newSpan(timeline: Timeline, ms: number, size: number): Stretch | null {
  const length = contentLength(timeline);
  if (length < MIN_ITEM_MS) return null;
  const start_ms = clamp(Math.round(ms), 0, length - MIN_ITEM_MS);
  return { start_ms, end_ms: Math.min(length, start_ms + size) };
}

function addOverlay(timeline: Timeline, kind: OverlayKind, ms: number, look: object): Added | null {
  const rows = overlays(timeline, kind);
  const span = newSpan(timeline, ms, DEFAULT_MS[kind]);
  if (!span || rows.length >= LIMITS[LIST[kind]]) return null;
  const id = nextId(rows, kind.charAt(0));
  return { timeline: withOverlays(timeline, kind, [...rows, { id, ...span, ...look }]), selection: { kind, id } };
}

export const addText = (timeline: Timeline, ms: number, text: string): Added | null =>
  addOverlay(timeline, 'text', ms, { text, position: 'BOTTOM', style: 'SUBTITLE', animation: 'FADE' });

export const addZoom = (timeline: Timeline, ms: number): Added | null => addOverlay(timeline, 'zoom', ms, { x: 0.5, y: 0.5, scale: 1.4 });

export const addBlur = (timeline: Timeline, ms: number): Added | null =>
  addOverlay(timeline, 'blur', ms, { x: 0.3, y: 0.45, width: 0.4, height: 0.1, strength: 20 });

export const addImage = (timeline: Timeline, ms: number, assetId: string): Added | null =>
  addOverlay(timeline, 'image', ms, { asset_id: assetId, x: 0.05, y: 0.05, width: 0.2, opacity: 1 });

/** A voice at full volume, or music under it with a fade at both ends. */
export function addAudio(timeline: Timeline, media: Media, ms: number, asset: Readonly<{ id: string; kind: TimelineAudio['kind'] }>): Added | null {
  const span = newSpan(timeline, ms, DEFAULT_MS.audio);
  if (!span || timeline.audio.length >= LIMITS.audio) return null;
  const id = nextId(timeline.audio, 'a');
  const music = asset.kind === 'MUSIC';
  const sound: TimelineAudio = {
    id,
    asset_id: asset.id,
    kind: asset.kind,
    start_ms: span.start_ms,
    offset_ms: 0,
    duration_ms: media.assets.get(asset.id) || span.end_ms - span.start_ms,
    volume: music ? 0.3 : 1,
    fade_in_ms: music ? 800 : 0,
    fade_out_ms: music ? 800 : 0,
  };
  return { timeline: { ...timeline, audio: [...timeline.audio, keepSound(sound, media, contentLength(timeline))] }, selection: { kind: 'audio', id } };
}

/** Where a row belongs in a list in time order. */
function placeIn(starts: readonly number[], ms: number): number {
  const following = starts.findIndex((start) => start > ms);
  return following < 0 ? starts.length : following;
}

/** A caption in the first room at or after a moment; null when there is none. */
export function addCue(timeline: Timeline, ms: number, text: string): Added | null {
  const { cues } = timeline.captions;
  const index = placeIn(cues.map((cue) => cue.start_ms), ms);
  const start_ms = Math.max(Math.round(ms), index > 0 ? cues[index - 1].end_ms : 0);
  const end_ms = Math.min(start_ms + DEFAULT_MS.caption, cues.at(index)?.start_ms ?? contentLength(timeline));
  if (end_ms - start_ms < MIN_ITEM_MS || cues.length >= LIMITS.cues) return null;
  return {
    timeline: withCues(timeline, [...cues.slice(0, index), { start_ms, end_ms, text }, ...cues.slice(index)]),
    selection: { kind: 'caption', id: String(index) },
  };
}

export function addMarker(timeline: Timeline, ms: number, label: string): Added | null {
  const { markers } = timeline;
  if (markers.length >= LIMITS.markers) return null;
  const at_ms = clamp(Math.round(ms), 0, contentLength(timeline));
  const index = placeIn(markers.map((marker) => marker.at_ms), at_ms);
  return {
    timeline: { ...timeline, markers: [...markers.slice(0, index), { at_ms, label }, ...markers.slice(index)] },
    selection: { kind: 'marker', id: String(index) },
  };
}
