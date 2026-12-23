import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { openaiChat } from '@services/openai/openai.client';
import { openAiGraphQLError } from '@services/openai/openai.errors';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { REPUTATION_AI_TASK, type ReplyLanguage, type ReplyStyle } from './reputation.constants';
import { detectLanguage, fenceReviewText, guardReply, type ReplyIssue } from './reputation.policy';

/**
 * The three AI helps, each run only when a person asks: a reply draft, a
 * complaint resolution idea, and improvement suggestions. Every call goes
 * through the one AI funnel (AI Features switch + usage limits), and each
 * prompt is the AI Library's (catalog/venueReputation.prompts.ts), so it can
 * be edited in the AI portal. A draft that breaks the reply rules is refused,
 * not shown.
 */

const LANGUAGE_WORDS: Readonly<Record<ReplyLanguage, string>> = {
  en: 'English',
  hi: 'Hindi in Devanagari script',
  hinglish: 'Hinglish (Hindi in Roman script mixed with English)',
};

const STYLE_WORDS: Readonly<Record<ReplyStyle, string>> = {
  PROFESSIONAL: 'professional and warm',
  FRIENDLY: 'friendly and personal',
  CONCISE: 'short: two sentences at most',
};

const ISSUE_WORDS: Readonly<Record<ReplyIssue, string>> = {
  PERSONAL_DETAIL: 'personal details',
  COMPENSATION_PROMISE: 'a promise of money or free items',
  PRESSURE_TO_CHANGE_REVIEW: 'a request to change the review',
};

type ReputationTask = (typeof REPUTATION_AI_TASK)[keyof typeof REPUTATION_AI_TASK];

export function refuseUnsafe(issues: readonly ReplyIssue[]): never {
  throw new GraphQLError(`A reply cannot contain ${issues.map((issue) => ISSUE_WORDS[issue]).join(', ')}`, {
    extensions: { code: 'BAD_USER_INPUT', issues },
  });
}

/** One AI call: the task's library prompt (its key is the task key) as the system turn, the fenced customer text as the user turn. */
async function ask(task: ReputationTask, variables: Record<string, string>, user: string, userId?: string, maxTokens = 400): Promise<string> {
  const system = await resolvePrompt(task, variables);
  const res = await openaiChat({
    task,
    model: system.model,
    messages: [
      { role: 'system', content: system.content },
      { role: 'user', content: user },
    ],
    temperature: 0.4,
    max_tokens: maxTokens,
    user_id: userId,
  });
  if (!res.ok) throw openAiGraphQLError(res);
  return res.content.trim();
}

export interface DraftInput {
  venueName: string;
  reviewText: string;
  rating: number;
  style: ReplyStyle;
  brandVoice: string;
  userId?: string;
}

/** A reply draft in the review's own language. */
export async function draftReply(input: DraftInput): Promise<{ text: string; language: ReplyLanguage }> {
  const language = detectLanguage(input.reviewText);
  const variables = {
    venue_name: input.venueName,
    rating: String(input.rating),
    language: LANGUAGE_WORDS[language],
    tone: STYLE_WORDS[input.style],
    brand_voice: input.brandVoice ? ` The venue describes its voice as: ${input.brandVoice.slice(0, 300)}.` : '',
  };
  const text = await ask(REPUTATION_AI_TASK.REPLY, variables, fenceReviewText(input.reviewText || '(no comment, rating only)'), input.userId);
  const check = guardReply(text);
  if (!check.ok) refuseUnsafe(check.issues);
  return { text: text.slice(0, 4000), language };
}

/** A next step for a complaint, for the venue's staff only. */
export async function suggestResolution(input: { venueName: string; overall: number; comment: string; categories: string; userId?: string }): Promise<string> {
  const variables = { venue_name: input.venueName, overall: String(input.overall) };
  return ask(REPUTATION_AI_TASK.RESOLUTION, variables, fenceReviewText(`${input.comment}\nCategory ratings: ${input.categories}`), input.userId);
}

/** The hash an improvement suggestion is cached under: the same feedback never pays for AI twice. */
export const insightHash = (lines: readonly string[]): string => createHash('sha256').update(lines.join('\n')).digest('hex');

/** Improvement ideas from the venue's first-party feedback only. */
export async function suggestImprovements(venueName: string, lines: readonly string[], userId?: string): Promise<string> {
  return ask(REPUTATION_AI_TASK.IMPROVEMENTS, { venue_name: venueName }, fenceReviewText(lines.join('\n')), userId, 500);
}
