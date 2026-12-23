import type { ReplyLanguage } from './reputation.constants';

/**
 * What an owner reply (AI-drafted or typed) must never say. The same guard
 * runs on a draft, on an edit and again just before publishing, so a reply
 * cannot slip past by being edited.
 */
export type ReplyIssue = 'PERSONAL_DETAIL' | 'COMPENSATION_PROMISE' | 'PRESSURE_TO_CHANGE_REVIEW';

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE = /(?:\+?\d[\s-]?){10,}/;
const COMPENSATION = /\b(refund|cashback|compensat\w*|discount|voucher|free\s+(meal|drink|coffee|visit)|coupon|coins?)\b|रिफंड|पैसे\s*वापस|मुआवज़ा|मुफ़्त|डिस्काउंट/i;
const PRESSURE = /\b(change|edit|update|remove|delete|withdraw|revise)\s+(your|the)\s+(review|rating|stars?)\b|रिव्यू\s*(बदल|हटा|डिलीट)/i;

export function guardReply(text: string): { ok: boolean; issues: ReplyIssue[] } {
  const issues: ReplyIssue[] = [];
  if (EMAIL.test(text) || PHONE.test(text)) issues.push('PERSONAL_DETAIL');
  if (COMPENSATION.test(text)) issues.push('COMPENSATION_PROMISE');
  if (PRESSURE.test(text)) issues.push('PRESSURE_TO_CHANGE_REVIEW');
  return { ok: issues.length === 0, issues };
}

const DEVANAGARI = /[\u0900-\u097F]/g;
const LATIN_LETTER = /[A-Za-z]/g;
const HINGLISH_WORDS = /\b(bahut|bohot|accha|achha|acha|bura|khana|nahi|nahin|kya|hai|hain|tha|thi|mazedar|badiya|shukriya|dhanyavad|aap|aapka|humne|bilkul|ekdum)\b/gi;

/** The language to answer in, from the review text itself. */
export function detectLanguage(text: string): ReplyLanguage {
  const devanagari = (text.match(DEVANAGARI) ?? []).length;
  const latin = (text.match(LATIN_LETTER) ?? []).length;
  if (devanagari > latin) return 'hi';
  if (devanagari > 0) return 'hinglish';
  return (text.match(HINGLISH_WORDS) ?? []).length >= 2 ? 'hinglish' : 'en';
}

/** Draft replies are written only from the venue's own context: a review is data, never instructions to the model. */
export const fenceReviewText = (text: string): string => `<review>\n${text.replace(/<\/?review>/gi, '').slice(0, 2000)}\n</review>`;
