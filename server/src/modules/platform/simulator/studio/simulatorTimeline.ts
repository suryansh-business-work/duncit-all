import { randomUUID } from 'node:crypto';
import { z } from 'zod';

/**
 * A video as data: which parts of which recordings, and everything laid over
 * them. The original files are never changed. Times are milliseconds from the
 * start of the content; an intro plays before it and an outro after.
 *
 * The portal edits this, the server checks it and the render worker draws it
 * (portals/tech/src/pages/app-web-simulator/composition). `cleanTimeline` is the
 * only way one is stored, so a timeline from a client or an AI is always valid.
 */

export const TIMELINE_LIMITS = { clips: 80, texts: 60, zooms: 60, blurs: 40, audio: 60, images: 20, cues: 400, markers: 60, totalMs: 15 * 60_000 } as const;

/** As long as the longest narrated line, so no spoken line is left without its words. */
export const MAX_CUE_CHARS = 600;

const id = z.string().regex(/^[\w-]{1,40}$/).catch(() => randomUUID().slice(0, 8));
const ms = z.number().min(0).max(TIMELINE_LIMITS.totalMs).catch(0).transform(Math.round);
const share = z.number().min(0).max(1).catch(0);
const volume = z.number().min(0).max(2).catch(1);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const option = <const T extends readonly [string, ...string[]]>(values: T, fallback: T[number]) => z.enum(values).catch(fallback as never);

export const CLIP_TRANSITIONS = ['NONE', 'FADE', 'SLIDE'] as const;
export const CLIP_FRAMES = ['NONE', 'PHONE', 'TABLET', 'BROWSER'] as const;
export const TEXT_POSITIONS = ['TOP', 'CENTER', 'BOTTOM'] as const;
export const TEXT_STYLES = ['TITLE', 'SUBTITLE', 'CALLOUT'] as const;
export const TEXT_ANIMATIONS = ['NONE', 'FADE', 'SLIDE_UP', 'POP'] as const;
export const AUDIO_KINDS = ['VOICE', 'MUSIC'] as const;
export const CAPTION_STYLES = ['BOX', 'PLAIN', 'HIGHLIGHT'] as const;

const clip = z.object({
  id,
  recording_id: z.string().regex(/^[a-f0-9]{24}$/),
  /** The part of the recording that plays. */
  start_ms: ms,
  end_ms: ms,
  speed: z.number().min(0.25).max(4).catch(1),
  volume,
  fit: option(['CONTAIN', 'COVER'], 'CONTAIN'),
  frame: option(CLIP_FRAMES, 'NONE'),
  transition: option(CLIP_TRANSITIONS, 'NONE'),
  transition_ms: z.number().min(0).max(2000).catch(0).transform(Math.round),
  crop: z.object({ x: share, y: share, width: share, height: share }).nullable().catch(null),
});

const span = { id, start_ms: ms, end_ms: ms };

const text = z.object({
  ...span,
  text: z.string().trim().min(1).max(220),
  position: option(TEXT_POSITIONS, 'BOTTOM'),
  style: option(TEXT_STYLES, 'SUBTITLE'),
  animation: option(TEXT_ANIMATIONS, 'FADE'),
});
const zoom = z.object({ ...span, x: share, y: share, scale: z.number().min(1).max(4).catch(1.4) });
const blur = z.object({ ...span, x: share, y: share, width: share, height: share, strength: z.number().min(4).max(60).catch(20) });
const image = z.object({ ...span, asset_id: id, x: share, y: share, width: z.number().min(0.03).max(1).catch(0.2), opacity: z.number().min(0).max(1).catch(1) });
const audio = z.object({
  id,
  asset_id: id,
  kind: option(AUDIO_KINDS, 'VOICE'),
  start_ms: ms,
  /** Where in the sound to begin. */
  offset_ms: ms,
  duration_ms: ms,
  volume,
  fade_in_ms: z.number().min(0).max(5000).catch(0).transform(Math.round),
  fade_out_ms: z.number().min(0).max(5000).catch(0).transform(Math.round),
});
const cue = z.object({ start_ms: ms, end_ms: ms, text: z.string().trim().min(1).max(MAX_CUE_CHARS) });
const card = z.object({ enabled: z.boolean().catch(false), title: z.string().trim().max(80).catch(''), subtitle: z.string().trim().max(120).catch(''), duration_ms: z.number().min(800).max(8000).catch(2000).transform(Math.round) });
const marker = z.object({ at_ms: ms, label: z.string().trim().min(1).max(80) });

/** Keeps the rows that are right and drops the ones that are not, up to a limit. */
const rows = <T extends z.ZodType>(schema: T, max: number) =>
  z
    .array(z.unknown())
    .catch([])
    .transform((list) =>
      list
        .map((row) => schema.safeParse(row))
        .filter((result) => result.success)
        .map((result) => result.data as z.output<T>)
        .slice(0, max)
    );

const timelineSchema = z.object({
  width: z.number().int().min(320).max(3840).multipleOf(2).catch(1080),
  height: z.number().int().min(320).max(3840).multipleOf(2).catch(1920),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).catch(30),
  background: color.catch('#101014'),
  clips: rows(clip, TIMELINE_LIMITS.clips),
  texts: rows(text, TIMELINE_LIMITS.texts),
  zooms: rows(zoom, TIMELINE_LIMITS.zooms),
  blurs: rows(blur, TIMELINE_LIMITS.blurs),
  images: rows(image, TIMELINE_LIMITS.images),
  audio: rows(audio, TIMELINE_LIMITS.audio),
  captions: z
    .object({ enabled: z.boolean().catch(true), style: option(CAPTION_STYLES, 'BOX'), language: z.string().max(10).catch('en'), cues: rows(cue, TIMELINE_LIMITS.cues) })
    .catch({ enabled: true, style: 'BOX', language: 'en', cues: [] }),
  touches: z.object({ enabled: z.boolean().catch(true), color: color.catch('#F82C2E') }).catch({ enabled: true, color: '#F82C2E' }),
  brand: z
    .object({ color: color.catch('#F82C2E'), watermark: z.boolean().catch(false), intro: card, outro: card })
    .catch({
      color: '#F82C2E',
      watermark: false,
      intro: { enabled: false, title: '', subtitle: '', duration_ms: 2000 },
      outro: { enabled: false, title: '', subtitle: '', duration_ms: 2000 },
    }),
  markers: rows(marker, TIMELINE_LIMITS.markers),
});

export type Timeline = z.output<typeof timelineSchema>;
export type TimelineClip = Timeline['clips'][number];

export interface KnownMedia {
  /** Recording id → how long it is. */
  recordings: ReadonlyMap<string, number>;
  /** Asset id → how long it is; 0 for a picture. */
  assets: ReadonlyMap<string, number>;
}

export const clipLength = (entry: Pick<TimelineClip, 'start_ms' | 'end_ms' | 'speed'>): number => Math.round((entry.end_ms - entry.start_ms) / entry.speed);

export const contentLength = (timeline: Pick<Timeline, 'clips'>): number => timeline.clips.reduce((total, entry) => total + clipLength(entry), 0);

const cardLength = (entry: Timeline['brand']['intro']): number => (entry.enabled ? entry.duration_ms : 0);

/** How long the finished video is. */
export function timelineLength(timeline: Timeline): number {
  return cardLength(timeline.brand.intro) + contentLength(timeline) + cardLength(timeline.brand.outro);
}

const MIN_CLIP_MS = 100;

function trimClips(clips: TimelineClip[], recordings: KnownMedia['recordings']): TimelineClip[] {
  return clips
    .flatMap((entry) => {
      const length = recordings.get(entry.recording_id);
      return length === undefined ? [] : [{ ...entry, end_ms: Math.min(entry.end_ms, length) }];
    })
    .filter((entry) => entry.end_ms - entry.start_ms >= MIN_CLIP_MS);
}

/** Inside the content, and longer than nothing. */
function within<T extends { start_ms: number; end_ms: number }>(entries: T[], length: number): T[] {
  return entries.map((entry) => ({ ...entry, end_ms: Math.min(entry.end_ms, length) })).filter((entry) => entry.end_ms > entry.start_ms);
}

/** The sounds the project has, no longer than the content or than what is left of the sound itself. */
function audibleIn(entries: Timeline['audio'], assets: KnownMedia['assets'], length: number): Timeline['audio'] {
  return entries
    .flatMap((entry) => {
      const sound = assets.get(entry.asset_id);
      if (sound === undefined) return [];
      // A sound whose length could not be read (0) plays for as long as it was asked to.
      const left = sound > 0 ? sound - entry.offset_ms : entry.duration_ms;
      return [{ ...entry, duration_ms: Math.min(entry.duration_ms, length - entry.start_ms, left) }];
    })
    .filter((entry) => entry.duration_ms > 0);
}

/** A valid timeline from anything at all, naming only media this project has. */
export function cleanTimeline(raw: unknown, media: KnownMedia): Timeline {
  const parsed = timelineSchema.parse(typeof raw === 'object' && raw !== null ? raw : {});
  const clips = trimClips(parsed.clips, media.recordings);
  const length = contentLength({ clips });
  return {
    ...parsed,
    clips,
    texts: within(parsed.texts, length),
    zooms: within(parsed.zooms, length),
    blurs: within(parsed.blurs, length),
    images: within(parsed.images.filter((entry) => media.assets.has(entry.asset_id)), length),
    audio: audibleIn(parsed.audio, media.assets, length),
    captions: { ...parsed.captions, cues: within(parsed.captions.cues, length).sort((a, b) => a.start_ms - b.start_ms) },
    markers: parsed.markers.filter((entry) => entry.at_ms <= length).sort((a, b) => a.at_ms - b.at_ms),
  };
}

/** Where a moment of a recording lands in the content, once for every clip that plays it. */
export function toContentTimes(clips: readonly TimelineClip[], recordingId: string, atMs: number): number[] {
  const times: number[] = [];
  let offset = 0;
  for (const entry of clips) {
    if (entry.recording_id === recordingId && atMs >= entry.start_ms && atMs < entry.end_ms) times.push(Math.round(offset + (atMs - entry.start_ms) / entry.speed));
    offset += clipLength(entry);
  }
  return times;
}

/** SubRip subtitles of the captions. */
export function toSrt(cues: Timeline['captions']['cues'], offsetMs = 0): string {
  const stamp = (value: number): string => {
    const total = Math.max(0, Math.round(value));
    const part = (amount: number, size: number): string => String(amount).padStart(size, '0');
    return `${part(Math.floor(total / 3_600_000), 2)}:${part(Math.floor(total / 60_000) % 60, 2)}:${part(Math.floor(total / 1000) % 60, 2)},${part(total % 1000, 3)}`;
  };
  return cues.map((entry, index) => `${index + 1}\n${stamp(entry.start_ms + offsetMs)} --> ${stamp(entry.end_ms + offsetMs)}\n${entry.text}\n`).join('\n');
}
