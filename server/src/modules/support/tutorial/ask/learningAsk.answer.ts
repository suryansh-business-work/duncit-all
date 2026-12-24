import { sanitizeAnswer } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { openAiInvalidJsonError } from '@services/openai/openai.errors';
import { ANSWER_MAX_CHARS, FOLLOW_UP_CHARS, MAX_FOLLOW_UPS, SNIPPET_CHARS } from './learningAsk.constants';
import type { Excerpt } from './learningAsk.retrieve';
import { snippetOf } from './learningAsk.text';

/** What the model said, read back strictly: only what the excerpts can back up reaches the person. */

export interface AskSource {
  tutorial_id: string;
  title: string;
  portal: string;
  start_sec: number;
  snippet: string;
  /** Whether the person has watched this video (either recording of it). */
  watched: boolean;
}

export interface ParsedReply {
  answer: string;
  covered: boolean;
  used: number[];
  follow_ups: string[];
}

const oneLine = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The excerpt numbers the model cited: whole numbers that name an excerpt it was given, each once. */
function citedNumbers(value: unknown, available: number): number[] {
  const numbers = Array.isArray(value) ? value.filter((item): item is number => Number.isInteger(item) && item >= 1 && item <= available) : [];
  return [...new Set(numbers)];
}

/**
 * The answer, whether the excerpts covered the question, the excerpts it relied
 * on and the follow-up questions. An answer with no text is not an answer; links
 * in it are removed, since the person is never sent off the page by a model.
 */
export function parseReply(content: string, available: number): ParsedReply {
  let raw: unknown;
  try {
    raw = JSON.parse(content || '{}');
  } catch {
    throw openAiInvalidJsonError();
  }
  const reply = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const text = typeof reply.answer === 'string' ? reply.answer.trim().slice(0, ANSWER_MAX_CHARS) : '';
  if (text === '') throw openAiInvalidJsonError();
  const answer = sanitizeAnswer(text, { blockExternalLinks: true, allowedHosts: [] }).text.trim();
  if (answer === '') throw openAiInvalidJsonError();
  const used = citedNumbers(reply.used, available);
  const followUps = Array.isArray(reply.follow_ups) ? reply.follow_ups.map((item) => oneLine(item, FOLLOW_UP_CHARS)).filter((item) => item !== '') : [];
  return {
    answer,
    // Nothing was matched, so nothing can have covered it, whatever the model claims.
    covered: available > 0 && reply.covered !== false && (reply.covered === true || used.length > 0),
    used,
    follow_ups: [...new Set(followUps)].slice(0, MAX_FOLLOW_UPS),
  };
}

/** The excerpts a covered answer rests on; when it names none, the best two. A reply that covers nothing cites nothing. */
export function sourcesOf(reply: ParsedReply, excerpts: readonly Excerpt[]): { excerpt: Excerpt; number: number }[] {
  if (!reply.covered) return [];
  const numbers = reply.used.length > 0 ? reply.used : excerpts.slice(0, 2).map((_, index) => index + 1);
  return numbers.map((number) => ({ excerpt: excerpts[number - 1], number }));
}

/** A cited excerpt as the source chip the screen shows. */
export function toSource(excerpt: Excerpt): AskSource {
  return {
    tutorial_id: excerpt.candidate.row.id,
    title: excerpt.candidate.row.title,
    portal: excerpt.candidate.video.portal,
    start_sec: excerpt.window.start_sec,
    snippet: snippetOf(excerpt.text, SNIPPET_CHARS),
    watched: excerpt.candidate.level !== null,
  };
}
