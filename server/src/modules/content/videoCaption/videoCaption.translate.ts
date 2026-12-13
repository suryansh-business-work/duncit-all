import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import type { TutorialLanguage } from '@modules/support/tutorial/tutorial.model';
import type { VideoCaptionCue } from './videoCaption.model';
import { CAPTION_CUE_MAX_CHARS, CAPTION_MAX_CUES } from './videoCaption.validator';

/**
 * Captions from a transcript, and the same captions in the other language.
 * Timing is never touched by the AI: it translates the words line by line and
 * the cues keep their own start and end.
 */

const PROMPT = 'video_captions.translate';
/** Lines per AI call — a long video is translated in parts. */
export const TRANSLATE_BATCH = 100;
const LANGUAGE_NAMES: Record<TutorialLanguage, string> = { en: 'English', hi: 'Hindi' };

interface TimedText {
  start_ms: number;
  end_ms: number;
  text: string;
}

const tidy = (text: string) => text.replaceAll(/\s+/g, ' ').trim().slice(0, CAPTION_CUE_MAX_CHARS);

/**
 * Transcript lines as cues: in time order, words tidied and cut to a cue's
 * length, empty lines dropped, and each cue starting no earlier than the one
 * before it ended, so no two overlap.
 */
export function segmentsToCues(segments: readonly TimedText[]): VideoCaptionCue[] {
  const cues: VideoCaptionCue[] = [];
  for (const segment of [...segments].sort((a, b) => a.start_ms - b.start_ms)) {
    const text = tidy(segment.text);
    const previous = cues.at(-1);
    const start = Math.max(Math.round(segment.start_ms), previous?.end_ms ?? 0);
    const end = Math.round(segment.end_ms);
    if (text && end > start) cues.push({ start_ms: start, end_ms: end, text });
    if (cues.length === CAPTION_MAX_CUES) break;
  }
  return cues;
}

/** The `lines` of an AI answer, each tidied; [] when the answer is not that shape. */
export function answerLines(content: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }
  const lines = (parsed as { lines?: unknown } | null)?.lines;
  return Array.isArray(lines) ? lines.map((line) => (typeof line === 'string' ? tidy(line) : '')) : [];
}

/** One part's lines translated, or why not. */
async function translateBatch(texts: string[], target: TutorialLanguage, userId: string, detail: string): Promise<string[] | string> {
  const [system, user] = await Promise.all([
    resolvePrompt(PROMPT),
    resolvePrompt(`${PROMPT}.user`, { language: LANGUAGE_NAMES[target], lines: JSON.stringify(texts) }),
  ]);
  const answer = await openaiChat({
    task: 'video_captions.translate',
    detail,
    model: system.model || undefined,
    temperature: 0.2,
    max_tokens: 8000,
    json: true,
    messages: [
      { role: 'system', content: system.content },
      { role: 'user', content: user.content },
    ],
    user_id: userId || undefined,
  });
  if (!answer.ok) return answer.message;
  const lines = answerLines(answer.content);
  if (lines.length !== texts.length || lines.includes('')) return 'The translation did not match the captions.';
  return lines;
}

export type TranslateResult = { ok: true; cues: VideoCaptionCue[] } | { ok: false; message: string };

/** The cues in `target`, same timings; the first part that fails fails the whole track. */
export async function translateCues(cues: readonly VideoCaptionCue[], target: TutorialLanguage, userId: string, detail: string): Promise<TranslateResult> {
  const translated: VideoCaptionCue[] = [];
  for (let from = 0; from < cues.length; from += TRANSLATE_BATCH) {
    const part = cues.slice(from, from + TRANSLATE_BATCH);
    // One part at a time: a failed part stops the rest from spending.
    const lines = await translateBatch(
      part.map((cue) => cue.text),
      target,
      userId,
      detail
    );
    if (typeof lines === 'string') return { ok: false, message: lines };
    translated.push(...part.map((cue, index) => ({ ...cue, text: lines[index] })));
  }
  return { ok: true, cues: translated };
}
