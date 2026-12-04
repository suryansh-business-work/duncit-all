import { z } from 'zod';
import { makeOpenWaChatIdRule, OPENWA_HISTORY_LIMITS } from '@duncit/forms/schemas';
import type { QueryOpenwaChatHistoryArgs } from '@duncit/gql-types';
import { optionalDate, untilAfterSince, untilIssue } from '../filters';
import { isoOf, type Translate } from '../shared';

/** The account picker's "let the server choose" entry: the first connected account. */
export const FIRST_ACCOUNT = '*';
export const HISTORY_MODES = ['AUTO', 'LIVE', 'CACHED'] as const;

const isWholeIn = (text: string, min: number, max: number) => {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;
};

export function makeChatHistorySchema(t: Translate) {
  const { min, max } = OPENWA_HISTORY_LIMITS;
  return z
    .object({
      account_id: z.string(),
      chat_id: makeOpenWaChatIdRule(t),
      mode: z.enum(HISTORY_MODES),
      limit: z.string().refine((text) => isWholeIn(text, min, max), t('openwa.form.limitRange', { vars: { min, max } })),
      since: optionalDate(t),
      until: optionalDate(t),
    })
    .refine(untilAfterSince, untilIssue(t));
}

export type ChatHistoryValues = z.output<ReturnType<typeof makeChatHistorySchema>>;

export const CHAT_HISTORY_DEFAULTS: ChatHistoryValues = {
  account_id: FIRST_ACCOUNT,
  chat_id: '',
  mode: 'AUTO',
  limit: String(OPENWA_HISTORY_LIMITS.fallback),
  since: null,
  until: null,
};

/** What `openwaChatHistory` is asked: only what was chosen. */
export const toHistoryInput = (values: ChatHistoryValues): QueryOpenwaChatHistoryArgs['input'] => ({
  account_id: values.account_id === FIRST_ACCOUNT ? undefined : values.account_id,
  chat_id: values.chat_id,
  mode: values.mode,
  limit: Number(values.limit),
  since: isoOf(values.since),
  until: isoOf(values.until),
});
