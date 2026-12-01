import { bounded, line, record } from './videoGen.shared';
import type { VideoPlan } from './plan.sanitize';

/**
 * How good the plan is, out of 100: a reviewer's marks on what an audience sees,
 * and a rule-based mark on what the video model can actually draw. The reviewer
 * is a second AI call that did not write the plan; when it could not be read
 * there is no score, rather than a made-up one.
 */

export const REVIEW_PARTS = ['HOOK', 'CLARITY', 'VISUALS', 'CTA', 'PLATFORM_FIT'] as const;
export type ReviewPart = (typeof REVIEW_PARTS)[number];
export type ScorePartKey = ReviewPart | 'RENDERABLE';

export interface ScorePart {
  key: ScorePartKey;
  score: number;
  reason: string;
}

export interface VideoScore {
  total: number;
  parts: ScorePart[];
}

const WEIGHTS: Readonly<Record<ScorePartKey, number>> = { HOOK: 25, CLARITY: 15, VISUALS: 20, CTA: 15, PLATFORM_FIT: 10, RENDERABLE: 15 };

/** A prompt shorter than this leaves the model to invent the shot. */
const MIN_PROMPT_WORDS = 12;
/** Words video models draw as gibberish. */
const ASKS_FOR_WORDS = /\b(?:text|caption|subtitle|logo|sign(?:board)?|headline|title card)\b/i;
const MOVES = /\b(?:pan|push|pull|dolly|track|tilt|zoom|orbit|handheld|static|crane|follow|slow|camera)\w*/i;

const words = (value: string): number => value.split(/\s+/).filter(Boolean).length;

/** What the rules can tell without a model: is every scene a shot the model can draw? */
export function renderableMark(plan: Pick<VideoPlan, 'scenes'>): ScorePart {
  const total = plan.scenes.length;
  const thin = plan.scenes.filter((scene) => words(scene.visual_prompt) < MIN_PROMPT_WORDS).length;
  const lettered = plan.scenes.filter((scene) => ASKS_FOR_WORDS.test(scene.visual_prompt)).length;
  const still = plan.scenes.filter((scene) => !MOVES.test(scene.visual_prompt)).length;
  if (total === 0) return { key: 'RENDERABLE', score: 0, reason: 'There is no scene to render.' };
  const lost = (thin * 50 + lettered * 35 + still * 15) / total;
  const notes = [
    thin > 0 ? `${thin} of ${total} prompts are too short` : '',
    lettered > 0 ? `${lettered} of ${total} ask for written words, which the model cannot spell` : '',
    still > 0 ? `${still} of ${total} name no camera movement` : '',
  ].filter(Boolean);
  return { key: 'RENDERABLE', score: Math.max(0, Math.round(100 - lost)), reason: notes.length > 0 ? `${notes.join('; ')}.` : 'Every scene is a clear, drawable shot.' };
}

/** The reviewer's answer as marks, or null when any of them is missing. */
export function readReview(raw: unknown): ScorePart[] | null {
  const marks = record(record(raw).marks);
  const parts = REVIEW_PARTS.flatMap((key) => {
    const item = record(marks[key]);
    const score = bounded(item.score, 0, 100, Number.NaN);
    return Number.isNaN(score) ? [] : [{ key, score: Math.round(score), reason: line(item.reason, 300) }];
  });
  return parts.length === REVIEW_PARTS.length ? parts : null;
}

/** The review and the rules as one mark. */
export function scorePlan(plan: Pick<VideoPlan, 'scenes'>, review: readonly ScorePart[]): VideoScore {
  const parts = [...review, renderableMark(plan)];
  const weight = parts.reduce((sum, part) => sum + WEIGHTS[part.key], 0);
  return { total: Math.round(parts.reduce((sum, part) => sum + part.score * WEIGHTS[part.key], 0) / weight), parts };
}
