import { LIMIT_BOUNDS } from '@modules/ai/aiLimits/aiLimits.types';
import type { FieldDocs } from '../field-docs';

/** AI portal › Usage & Limits: the limits only — the texts are the schema's own. */
const USD = { minimum: 0, maximum: LIMIT_BOUNDS.maxUsd } as const;
const SOME_USD = { minimum: 0.01, maximum: LIMIT_BOUNDS.maxUsd } as const;
const TOKENS = { minimum: 1, maximum: LIMIT_BOUNDS.maxTokens } as const;
const NOTE = { maxLength: LIMIT_BOUNDS.maxNote } as const;
const DAYS = { minimum: 1, maximum: 90 } as const;

export const AI_LIMIT_DOCS: FieldDocs = {
  'QUERY:aiUsageReport': { args: { range_days: DAYS } },
  'QUERY:aiSubscriptionReport': { args: { range_days: DAYS } },
  'QUERY:myAiUsage': { args: { range_days: DAYS } },
  'QUERY:aiLimitFindPeople': { args: { search: { text: 'Part of a name or an email, two letters or more.', minLength: 2 } } },
  'MUTATION:updateAiLimitSettings': {
    args: { 'input.default_user_usd': USD, 'input.default_channel_usd': USD, 'input.default_user_limit_tokens': TOKENS },
  },
  'MUTATION:setAiLimit': { args: { 'input.limit_usd': USD, 'input.limit_tokens': TOKENS, 'input.note': NOTE } },
  'MUTATION:addAiLimitExtra': { args: { amount_usd: SOME_USD, note: NOTE } },
  'MUTATION:setAiLimitBlocked': { args: { note: NOTE } },
  'MUTATION:decideAiLimitRequest': { args: { 'input.amount_usd': SOME_USD, 'input.note': NOTE } },
  'MUTATION:requestMoreAiUsage': {
    args: { 'input.amount_usd': SOME_USD, 'input.reason': { minLength: LIMIT_BOUNDS.reasonMin, maxLength: LIMIT_BOUNDS.reasonMax } },
  },
};
