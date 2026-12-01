import type { Timeline } from '../../../composition/timeline';

/** The video's own settings, flat, the way a form edits them. */

/** The short side of each preset, as the server sizes a video. */
const SHORT_SIDE: Readonly<Record<string, number>> = { '720P': 720, '1080P': 1080, '1440P': 1440, '2160P': 2160 };
const RATIO: Readonly<Record<string, number>> = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5 };
const MAX_SIDE = 3840;

/** A size no preset or shape names. */
export const CUSTOM = 'CUSTOM';

export interface BrandSettings {
  color: string;
  watermark: boolean;
  touches: boolean;
  touches_color: string;
  intro: boolean;
  intro_title: string;
  intro_subtitle: string;
  intro_ms: number;
  outro: boolean;
  outro_title: string;
  outro_subtitle: string;
  outro_ms: number;
  captions: boolean;
  captions_style: Timeline['captions']['style'];
}

export function brandOf({ brand, touches, captions }: Timeline): BrandSettings {
  const { intro, outro } = brand;
  return {
    color: brand.color,
    watermark: brand.watermark,
    touches: touches.enabled,
    touches_color: touches.color,
    intro: intro.enabled,
    intro_title: intro.title,
    intro_subtitle: intro.subtitle,
    intro_ms: intro.duration_ms,
    outro: outro.enabled,
    outro_title: outro.title,
    outro_subtitle: outro.subtitle,
    outro_ms: outro.duration_ms,
    captions: captions.enabled,
    captions_style: captions.style,
  };
}

export function withBrand(timeline: Timeline, patch: Partial<BrandSettings>): Timeline {
  const next = { ...brandOf(timeline), ...patch };
  return {
    ...timeline,
    captions: { ...timeline.captions, enabled: next.captions, style: next.captions_style },
    touches: { enabled: next.touches, color: next.touches_color },
    brand: {
      color: next.color,
      watermark: next.watermark,
      intro: { enabled: next.intro, title: next.intro_title, subtitle: next.intro_subtitle, duration_ms: next.intro_ms },
      outro: { enabled: next.outro, title: next.outro_title, subtitle: next.outro_subtitle, duration_ms: next.outro_ms },
    },
  };
}

export interface OutputSettings {
  preset: string;
  aspect: string;
  width: number;
  height: number;
  fps: string;
  background: string;
}

interface Size {
  width: number;
  height: number;
}

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

/** The pixels of a preset in a shape. */
export function sizeOf(preset: string, aspect: string): Size | null {
  const short = SHORT_SIDE[preset];
  const ratio = RATIO[aspect];
  if (!short || !ratio) return null;
  const size = ratio >= 1 ? { width: short * ratio, height: short } : { width: short, height: short / ratio };
  const fit = Math.min(1, MAX_SIDE / Math.max(size.width, size.height));
  return { width: even(size.width * fit), height: even(size.height * fit) };
}

export function outputOf(timeline: Timeline): OutputSettings {
  const { width, height, fps, background } = timeline;
  const preset = Object.keys(SHORT_SIDE).find((name) => SHORT_SIDE[name] === Math.min(width, height)) ?? CUSTOM;
  const aspect = Object.keys(RATIO).find((name) => Math.abs(RATIO[name] - width / height) < 0.005) ?? CUSTOM;
  return { preset, aspect, width, height, fps: String(fps), background };
}

/** A preset or a shape sets the pixels; pixels written by hand are kept even. */
export function withOutput(timeline: Timeline, patch: Partial<OutputSettings>): Timeline {
  const next = { ...outputOf(timeline), ...patch };
  const named = patch.preset === undefined && patch.aspect === undefined ? null : sizeOf(next.preset === CUSTOM ? '1080P' : next.preset, next.aspect);
  const size = named ?? { width: even(next.width), height: even(next.height) };
  return { ...timeline, ...size, fps: Number(next.fps), background: next.background };
}
