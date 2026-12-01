import { z } from 'zod';
import type { Translate } from '@duncit/shell';

/** The languages the server writes in, as it lists them; AUTO is the one the person writes in. */
export const REPLY_LANGUAGES = [
  'AUTO',
  'ENGLISH',
  'HINDI',
  'HINGLISH',
  'BENGALI',
  'GUJARATI',
  'KANNADA',
  'MALAYALAM',
  'MARATHI',
  'ODIA',
  'PUNJABI',
  'TAMIL',
  'TELUGU',
  'URDU',
] as const;
export type SocialReplyLanguage = (typeof REPLY_LANGUAGES)[number];

/** What an AI reply goes by: the chat itself, or a prompt the marketer writes. */
export const REPLY_BASES = ['HISTORY', 'PROMPT'] as const;
export type SocialReplyBasis = (typeof REPLY_BASES)[number];

/** How to write a reply: the same for a suggestion and for a chat's auto-reply. */
export interface SocialReplyOptions {
  basis: SocialReplyBasis;
  prompt: string;
  language: SocialReplyLanguage;
}

/** What a chat is answered by when nobody has chosen. */
export const DEFAULT_REPLY_OPTIONS: Readonly<SocialReplyOptions> = { basis: 'HISTORY', prompt: '', language: 'AUTO' };

export const REPLY_PROMPT_MIN = 3;
export const REPLY_PROMPT_MAX = 1000;

/** A prompt is asked for only where the reply goes by it; the server holds it to the same lengths. */
export function checkPrompt({ basis, prompt }: Pick<SocialReplyOptions, 'basis' | 'prompt'>, ctx: z.RefinementCtx, t: Translate, path = 'prompt'): void {
  if (basis !== 'PROMPT') return;
  const { length } = prompt.trim();
  if (length < REPLY_PROMPT_MIN) ctx.addIssue({ code: 'custom', path: [path], message: t('marketing.replyOptions.promptRequired', { vars: { min: REPLY_PROMPT_MIN } }) });
  if (length > REPLY_PROMPT_MAX) ctx.addIssue({ code: 'custom', path: [path], message: t('marketing.replyOptions.promptTooLong', { vars: { max: REPLY_PROMPT_MAX } }) });
}

export const replyOptionsSchema = (t: Translate) =>
  z.object({ basis: z.enum(REPLY_BASES), prompt: z.string(), language: z.enum(REPLY_LANGUAGES) }).superRefine((values, ctx) => checkPrompt(values, ctx, t));

export const replyOptionsInput = ({ basis, prompt, language }: SocialReplyOptions): SocialReplyOptions => ({
  basis,
  prompt: basis === 'PROMPT' ? prompt.trim() : '',
  language,
});

/** A draft to edit, a chat the AI starts answering by itself, or one it already does. */
export type ReplyPurpose = 'SUGGEST' | 'AUTO_REPLY' | 'CHANGE_AUTO_REPLY';

export interface ReplyOptionsFormProps {
  purpose: ReplyPurpose;
  initial: SocialReplyOptions;
  /** The language the person writes in; null when their messages do not say. */
  detected: SocialReplyLanguage | null;
  busy: boolean;
  onSubmit: (options: SocialReplyOptions) => Promise<void> | void;
  onCancel: () => void;
}
