import { GraphQLError } from 'graphql';
import { isEmailAddress } from '@utils/email';
import { PHONE_NUMBER_REGEX } from '@utils/phone';
import { EXTERNAL_SURVEY_LIMITS as L, MULTI_TYPES, OPTION_TYPES } from './externalSurvey.constants';
import type { ExternalQuestion, StoredAnswer } from './externalSurvey.model';

/**
 * Checking and reading a visitor's answers against the survey's questions.
 *
 * Autosave (`partial`) keeps whatever is valid and drops the rest silently —
 * a half-typed email must not block the next screen. Submit (`strict`) refuses
 * with every problem at once, keyed by question, so the page can mark each one.
 */

export interface NormalizedAnswers {
  answers: { qid: string; value: string | null; values: string[] }[];
  answered_count: number;
  progress: number;
  last_qid: string | null;
}

type Check = { ok: true; value: string | null; values: string[] } | { ok: false; message: string };

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const YES_NO = new Set(['YES', 'NO']);

const one = (value: string): Check => ({ ok: true, value, values: [] });
const bad = (message: string): Check => ({ ok: false, message });

const answerable = (questions: readonly ExternalQuestion[]) => questions.filter((q) => q.type !== 'SECTION');

function checkNumber(raw: string, min: number, max: number, integer: boolean): Check {
  const n = Number(raw);
  if (!Number.isFinite(n) || (integer && !Number.isInteger(n))) return bad('Enter a valid number');
  if (n < min || n > max) return bad(`Pick a number from ${min} to ${max}`);
  return one(String(n));
}

function checkText(q: ExternalQuestion, raw: string): Check {
  const max = q.type === 'LONG_TEXT' ? L.longText : L.shortText;
  if (raw.length > max) return bad(`Keep it under ${max} characters`);
  if (q.type === 'EMAIL' && !isEmailAddress(raw.toLowerCase())) return bad('Enter a valid email address');
  if (q.type === 'PHONE' && !PHONE_NUMBER_REGEX.test(raw.replace(/^\+/, ''))) return bad('Enter a valid phone number');
  if (q.type === 'DATE' && (!DATE_ONLY.test(raw) || Number.isNaN(Date.parse(raw)))) return bad('Enter a valid date');
  return one(q.type === 'EMAIL' ? raw.toLowerCase() : raw);
}

/** One answer's check. `null` means "no answer given" (empty), which only `required` can refuse. */
function checkOne(q: ExternalQuestion, answer: StoredAnswer): Check | null {
  const raw = String(answer.value ?? '').trim();
  const picked = [...new Set((answer.values ?? []).map((v) => String(v).trim()).filter(Boolean))];
  if (MULTI_TYPES.has(q.type)) {
    if (picked.length === 0) return null;
    const known = new Set(q.options.map((o) => o.oid));
    return picked.every((v) => known.has(v)) ? { ok: true, value: null, values: picked } : bad('Pick from the options shown');
  }
  if (!raw) return null;
  if (OPTION_TYPES.has(q.type)) return q.options.some((o) => o.oid === raw) ? one(raw) : bad('Pick from the options shown');
  switch (q.type) {
    case 'YES_NO':
      return YES_NO.has(raw) ? one(raw) : bad('Pick yes or no');
    case 'RATING':
      return checkNumber(raw, 1, q.scale_max ?? 5, true);
    case 'NPS':
      return checkNumber(raw, 0, 10, true);
    case 'NUMBER':
      return checkNumber(raw, q.min_value ?? Number.NEGATIVE_INFINITY, q.max_value ?? Number.POSITIVE_INFINITY, false);
    default:
      return checkText(q, raw);
  }
}

const invalidAnswers = (fields: Record<string, string>) =>
  new GraphQLError('Some answers need a fix', { extensions: { code: 'BAD_USER_INPUT', fields } });

/** Check every answer; `strict` also asks for each required question and throws on any problem. */
export function normalizeAnswers(questions: readonly ExternalQuestion[], raw: readonly StoredAnswer[], strict: boolean): NormalizedAnswers {
  const byQid = new Map(raw.map((a) => [String(a.qid), a]));
  const fields: Record<string, string> = {};
  const answers: NormalizedAnswers['answers'] = [];
  const asked = answerable(questions);
  let last: string | null = null;
  for (const q of asked) {
    const given = byQid.get(q.qid);
    const check = given ? checkOne(q, given) : null;
    if (check === null) {
      if (strict && q.required) fields[q.qid] = 'This question is required';
      continue;
    }
    if (!check.ok) {
      if (strict) fields[q.qid] = check.message;
      continue;
    }
    answers.push({ qid: q.qid, value: check.value, values: check.values });
    last = q.qid;
  }
  if (strict && Object.keys(fields).length > 0) throw invalidAnswers(fields);
  const progress = asked.length === 0 ? 0 : Math.round((answers.length / asked.length) * 100);
  return { answers, answered_count: answers.length, progress, last_qid: last };
}

/** One question and its answer, in words a person reads. */
export interface AnswerItem {
  qid: string;
  title: string;
  type: string;
  answer: string;
}

/** Read an answer back as text: option ids become their labels, YES/NO stays a word. */
export function answerText(q: ExternalQuestion, answer: StoredAnswer | undefined): string {
  if (!answer) return '';
  const label = (oid: string) => q.options.find((o) => o.oid === oid)?.label ?? oid;
  if (MULTI_TYPES.has(q.type)) return (answer.values ?? []).map(label).join(', ');
  const value = answer.value ?? '';
  if (OPTION_TYPES.has(q.type)) return label(value);
  if (q.type === 'RATING') return value ? `${value} / ${q.scale_max ?? 5}` : '';
  return value;
}

/** Every answerable question with its answer ('' when skipped), in survey order. */
export function answerItems(questions: readonly ExternalQuestion[], answers: readonly StoredAnswer[]): AnswerItem[] {
  const byQid = new Map(answers.map((a) => [a.qid, a]));
  return answerable(questions).map((q) => ({ qid: q.qid, title: q.title, type: q.type, answer: answerText(q, byQid.get(q.qid)) }));
}
