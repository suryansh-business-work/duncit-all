import { randomUUID } from 'node:crypto';
import { bounded, line, record } from './videoGen.shared';

/**
 * A plan as everything downstream may trust it. What a model answered, and what
 * a person edited, both come through here: a field that is missing is empty, a
 * length that is too long is cut, and the scenes add up to the video asked for.
 */

export const PACINGS = ['SLOW', 'MEDIUM', 'FAST'] as const;
export type Pacing = (typeof PACINGS)[number];

export const PLAN_LIMITS = { maxScenes: 12, minSceneS: 2, maxSceneS: 8, minLengthS: 6, maxLengthS: 90, prompt: 900, text: 90 } as const;

export interface VideoScene {
  id: string;
  title: string;
  /** What ComfyUI is asked to draw, in English: subject, action, place, light, lens, movement. */
  visual_prompt: string;
  negative_prompt: string;
  /** The words on screen while the scene plays; '' for none. */
  on_screen_text: string;
  seconds: number;
}

export interface VideoPlan {
  strategy: string;
  hook: string;
  caption: string;
  hashtags: string[];
  cta: string;
  pacing: Pacing;
  music_mood: string;
  scenes: VideoScene[];
}

/** What no clip should show: the faults video models make, and words they cannot spell. */
export const DEFAULT_NEGATIVE =
  'text, captions, subtitles, watermark, logo, signature, distorted face, extra fingers, deformed hands, flicker, jitter, low quality, blurry, static frame';

const MAX_HASHTAGS = 15;

function sceneOf(raw: unknown, taken: Set<string>): VideoScene[] {
  const item = record(raw);
  const visual_prompt = line(item.visual_prompt, PLAN_LIMITS.prompt);
  // A scene with no picture to draw is nothing to render.
  if (!visual_prompt) return [];
  const wanted = line(item.id, 12);
  const id = wanted && !taken.has(wanted) ? wanted : randomUUID().slice(0, 8);
  taken.add(id);
  return [
    {
      id,
      title: line(item.title, 80),
      visual_prompt,
      negative_prompt: line(item.negative_prompt, PLAN_LIMITS.prompt) || DEFAULT_NEGATIVE,
      on_screen_text: line(item.on_screen_text, PLAN_LIMITS.text),
      seconds: bounded(item.seconds, PLAN_LIMITS.minSceneS, PLAN_LIMITS.maxSceneS, 4),
    },
  ];
}

export function sanitizeScenes(raw: unknown): VideoScene[] {
  const taken = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((item) => sceneOf(item, taken)).slice(0, PLAN_LIMITS.maxScenes);
}

/** Scenes stretched or cut evenly towards the length asked for, each kept within what a clip can be. */
export function fitScenes(scenes: readonly VideoScene[], lengthS: number): VideoScene[] {
  const total = scenes.reduce((sum, scene) => sum + scene.seconds, 0);
  if (total <= 0) return [...scenes];
  const ratio = lengthS / total;
  return scenes.map((scene) => ({
    ...scene,
    seconds: Math.round(Math.min(PLAN_LIMITS.maxSceneS, Math.max(PLAN_LIMITS.minSceneS, scene.seconds * ratio)) * 10) / 10,
  }));
}

function hashtagsOf(raw: unknown): string[] {
  const tags = (Array.isArray(raw) ? raw : [])
    .map((tag) => line(tag, 60).replaceAll(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean)
    .map((tag) => `#${tag}`);
  return [...new Set(tags)].slice(0, MAX_HASHTAGS);
}

const pacingOf = (raw: unknown): Pacing => PACINGS.find((item) => item === line(raw, 10).toUpperCase()) ?? 'MEDIUM';

/** A model's answer as a plan of this length, or null when it holds nothing to render. */
export function sanitizePlan(raw: unknown, lengthS: number): VideoPlan | null {
  const item = record(raw);
  const scenes = sanitizeScenes(item.scenes);
  if (scenes.length === 0) return null;
  return {
    strategy: line(item.strategy, 1200),
    hook: line(item.hook, PLAN_LIMITS.text),
    caption: line(item.caption, 1200),
    hashtags: hashtagsOf(item.hashtags),
    cta: line(item.cta, 60),
    pacing: pacingOf(item.pacing),
    music_mood: line(item.music_mood, 120),
    scenes: fitScenes(scenes, lengthS),
  };
}
