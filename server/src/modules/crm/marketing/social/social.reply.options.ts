import { GraphQLError } from 'graphql';
import { Schema } from 'mongoose';
import { z } from 'zod';
import { inspectUserInput } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { REPLY_LANGUAGES, type ReplyLanguage } from './social.reply.language';

/**
 * How a marketer asks the AI to write into a chat, for "Suggest reply"
 * (social.chat.suggest.ts) and for the auto-reply switch
 * (social.aiReply.draft.ts) alike: what it goes by, and the language.
 *
 * HISTORY answers what the person wrote; PROMPT writes what the marketer asks
 * for, with the chat beside it. A prompt is a wish, never a rule: it is read
 * for an attempt to change the AI's own rules before it is kept or used.
 */
export const REPLY_BASES = ['HISTORY', 'PROMPT'] as const;
export type ReplyBasis = (typeof REPLY_BASES)[number];

export const REPLY_PROMPT_MIN = 3;
export const REPLY_PROMPT_MAX = 1000;

export interface ReplyOptions {
  basis: ReplyBasis;
  /** What the marketer asked for; '' by HISTORY. */
  prompt: string;
  language: ReplyLanguage;
}

/** What every suggestion was before there was a choice, and what a chat is answered by when none was made. */
export const DEFAULT_REPLY_OPTIONS: Readonly<ReplyOptions> = { basis: 'HISTORY', prompt: '', language: 'AUTO' };

const replyOptionsInput = z
  .object({ basis: z.enum(REPLY_BASES), prompt: z.string().trim().max(REPLY_PROMPT_MAX).nullish(), language: z.enum(REPLY_LANGUAGES) })
  .strict();

/** Kept on a chat whose auto-reply a marketer turned on. */
export const replyOptionsSchema = new Schema(
  {
    basis: { type: String, enum: REPLY_BASES, default: DEFAULT_REPLY_OPTIONS.basis },
    prompt: { type: String, default: DEFAULT_REPLY_OPTIONS.prompt },
    language: { type: String, enum: REPLY_LANGUAGES, default: DEFAULT_REPLY_OPTIONS.language },
  },
  { _id: false }
);

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** The prompt without hidden characters; refused when it is none, or when it tries to steer the AI's own rules. */
function readPrompt(raw: string): string {
  const { text, blocked, escalation } = inspectUserInput(raw);
  if (blocked || escalation) badInput('prompt: it reads like an attempt to change the AI’s rules or to see private data. Say only what the reply should be about.');
  const prompt = text.trim();
  if (prompt.length < REPLY_PROMPT_MIN) badInput(`prompt: write at least ${REPLY_PROMPT_MIN} characters on what the reply should say`);
  return prompt;
}

/** The options as they may be used and kept; a client that sends none gets what it always had. */
export function readReplyOptions(input: unknown): ReplyOptions {
  if (input === null || input === undefined) return { ...DEFAULT_REPLY_OPTIONS };
  const parsed = replyOptionsInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    badInput(`${issue.path.join('.') || 'options'}: ${issue.message}`);
  }
  const { basis, language, prompt } = parsed.data;
  return { basis, language, prompt: basis === 'PROMPT' ? readPrompt(prompt ?? '') : '' };
}
