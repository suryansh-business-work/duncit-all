/**
 * The video as data, and the arithmetic every part of it shares: the editor,
 * the player and the render worker all read time from here.
 *
 * Mirrors server/src/modules/platform/simulator/studio/simulatorTimeline.ts,
 * which is the only place one is validated. Nothing in this folder imports the
 * portal's packages: the render worker bundles it on its own.
 */

export interface TimelineCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TimelineClip {
  id: string;
  recording_id: string;
  /** The part of the recording that plays. */
  start_ms: number;
  end_ms: number;
  speed: number;
  volume: number;
  fit: 'CONTAIN' | 'COVER';
  frame: 'NONE' | 'PHONE' | 'TABLET' | 'BROWSER';
  transition: 'NONE' | 'FADE' | 'SLIDE';
  transition_ms: number;
  crop: TimelineCrop | null;
}

interface Span {
  id: string;
  start_ms: number;
  end_ms: number;
}

export interface TimelineText extends Span {
  text: string;
  position: 'TOP' | 'CENTER' | 'BOTTOM';
  style: 'TITLE' | 'SUBTITLE' | 'CALLOUT';
  animation: 'NONE' | 'FADE' | 'SLIDE_UP' | 'POP';
}

export interface TimelineZoom extends Span {
  x: number;
  y: number;
  scale: number;
}

export interface TimelineBlur extends Span {
  x: number;
  y: number;
  width: number;
  height: number;
  strength: number;
}

export interface TimelineImage extends Span {
  asset_id: string;
  x: number;
  y: number;
  width: number;
  opacity: number;
}

export interface TimelineAudio {
  id: string;
  asset_id: string;
  kind: 'VOICE' | 'MUSIC';
  start_ms: number;
  offset_ms: number;
  duration_ms: number;
  volume: number;
  fade_in_ms: number;
  fade_out_ms: number;
}

export interface TimelineCue {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface TimelineCard {
  enabled: boolean;
  title: string;
  subtitle: string;
  duration_ms: number;
}

export interface Timeline {
  width: number;
  height: number;
  fps: number;
  background: string;
  clips: TimelineClip[];
  texts: TimelineText[];
  zooms: TimelineZoom[];
  blurs: TimelineBlur[];
  images: TimelineImage[];
  audio: TimelineAudio[];
  captions: { enabled: boolean; style: 'BOX' | 'PLAIN' | 'HIGHLIGHT'; language: string; cues: TimelineCue[] };
  touches: { enabled: boolean; color: string };
  brand: { color: string; watermark: boolean; intro: TimelineCard; outro: TimelineCard };
  markers: { at_ms: number; label: string }[];
}

export interface VideoRecording {
  id: string;
  url: string;
  width: number;
  height: number;
  interactions: { at_ms: number; type: string; x: number; y: number }[];
}

export interface VideoAsset {
  id: string;
  kind: string;
  url: string;
}

/** What the composition is given: in the player from the portal, in a render from the server. */
export interface VideoProps {
  timeline: Timeline;
  recordings: VideoRecording[];
  assets: VideoAsset[];
}

export const toFrames = (ms: number, fps: number): number => Math.round((ms / 1000) * fps);

export const toMs = (frames: number, fps: number): number => (frames / fps) * 1000;

export const clipLength = (clip: Pick<TimelineClip, 'start_ms' | 'end_ms' | 'speed'>): number => Math.round((clip.end_ms - clip.start_ms) / clip.speed);

export const contentLength = (timeline: Pick<Timeline, 'clips'>): number => timeline.clips.reduce((total, clip) => total + clipLength(clip), 0);

const cardLength = (card: TimelineCard): number => (card.enabled ? card.duration_ms : 0);

export const introLength = (timeline: Timeline): number => cardLength(timeline.brand.intro);

export function timelineLength(timeline: Timeline): number {
  return introLength(timeline) + contentLength(timeline) + cardLength(timeline.brand.outro);
}

/** A video is never shorter than one frame, however empty. */
export const timelineFrames = (timeline: Timeline): number => Math.max(1, toFrames(timelineLength(timeline), timeline.fps));

export interface PlacedClip {
  clip: TimelineClip;
  from_ms: number;
  length_ms: number;
}

/** Every clip with where it begins in the content. */
export function placeClips(clips: readonly TimelineClip[]): PlacedClip[] {
  let at = 0;
  return clips.map((clip) => {
    const placed = { clip, from_ms: at, length_ms: clipLength(clip) };
    at += placed.length_ms;
    return placed;
  });
}

export interface Touch {
  key: string;
  at_ms: number;
  x: number;
  y: number;
}

export const isAt = (span: Pick<Span, 'start_ms' | 'end_ms'>, ms: number): boolean => ms >= span.start_ms && ms < span.end_ms;

const EASE_MS = 350;

const smooth = (value: number): number => value * value * (3 - 2 * value);

/** How far the picture is zoomed at a moment, easing in and out of each zoom. */
export function zoomAt(zooms: readonly TimelineZoom[], ms: number): { scale: number; x: number; y: number } {
  const zoom = zooms.find((entry) => isAt(entry, ms));
  if (!zoom) return { scale: 1, x: 0.5, y: 0.5 };
  const ease = Math.min(EASE_MS, (zoom.end_ms - zoom.start_ms) / 2);
  const edge = Math.min(ms - zoom.start_ms, zoom.end_ms - ms);
  const amount = smooth(Math.min(1, edge / ease));
  return { scale: 1 + (zoom.scale - 1) * amount, x: zoom.x, y: zoom.y };
}

/** How loud a sound is at a moment of its own, fading at both ends. */
export function volumeAt(audio: Pick<TimelineAudio, 'volume' | 'fade_in_ms' | 'fade_out_ms' | 'duration_ms'>, ms: number): number {
  const rise = audio.fade_in_ms > 0 ? Math.min(1, ms / audio.fade_in_ms) : 1;
  const fall = audio.fade_out_ms > 0 ? Math.min(1, Math.max(0, audio.duration_ms - ms) / audio.fade_out_ms) : 1;
  return audio.volume * Math.min(rise, fall);
}

/** How far into its transition a clip is, from 0 (just begun) to 1 (fully there). */
export function transitionAt(clip: Pick<TimelineClip, 'transition' | 'transition_ms'>, ms: number): number {
  if (clip.transition === 'NONE' || clip.transition_ms <= 0) return 1;
  return smooth(Math.min(1, Math.max(0, ms) / clip.transition_ms));
}

/** Where a recording sits inside the video: its box in pixels, whole or filling. */
export function fitBox(clip: Pick<TimelineClip, 'fit' | 'frame' | 'crop'>, source: { width: number; height: number }, video: { width: number; height: number }): { width: number; height: number; left: number; top: number } {
  const ratio = (source.width * (clip.crop?.width || 1)) / (source.height * (clip.crop?.height || 1));
  const margin = clip.frame === 'NONE' ? 1 : 0.88;
  const room = { width: video.width * margin, height: video.height * margin };
  const byWidth = { width: room.width, height: room.width / ratio };
  const byHeight = { width: room.height * ratio, height: room.height };
  const fits = byWidth.height <= room.height;
  const contain = clip.fit === 'CONTAIN' || clip.frame !== 'NONE';
  const size = fits === contain ? byWidth : byHeight;
  return { ...size, left: (video.width - size.width) / 2, top: (video.height - size.height) / 2 };
}

/** Where a point of a recording is in the video, as shares of it; null when the crop leaves it out. */
export function pointInVideo(clip: Pick<TimelineClip, 'fit' | 'frame' | 'crop'>, recording: { width: number; height: number }, video: { width: number; height: number }, point: { x: number; y: number }): { x: number; y: number } | null {
  const crop = clip.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const inside = { x: (point.x - crop.x) / (crop.width || 1), y: (point.y - crop.y) / (crop.height || 1) };
  if (inside.x < 0 || inside.x > 1 || inside.y < 0 || inside.y > 1) return null;
  const box = fitBox(clip, recording, video);
  return { x: (box.left + inside.x * box.width) / video.width, y: (box.top + inside.y * box.height) / video.height };
}

/** Every press of every recording, when and where it lands in the content. */
export function touchesOf(timeline: Pick<Timeline, 'clips' | 'width' | 'height'>, recordings: readonly VideoRecording[]): Touch[] {
  const byId = new Map(recordings.map((recording) => [recording.id, recording]));
  return placeClips(timeline.clips).flatMap(({ clip, from_ms }) => {
    const recording = byId.get(clip.recording_id);
    if (!recording) return [];
    return recording.interactions
      .filter((entry) => entry.type === 'CLICK' && entry.at_ms >= clip.start_ms && entry.at_ms < clip.end_ms)
      .flatMap((entry) => {
        const point = pointInVideo(clip, recording, timeline, entry);
        const at_ms = from_ms + (entry.at_ms - clip.start_ms) / clip.speed;
        return point ? [{ key: `${clip.id}:${entry.at_ms}:${entry.x}:${entry.y}`, at_ms, ...point }] : [];
      });
  });
}
