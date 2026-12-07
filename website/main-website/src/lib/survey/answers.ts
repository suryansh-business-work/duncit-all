import { EMAIL, PHONE_INTL_PLUS } from '@duncit/regex';
import type { SurveyAnswer, SurveyAnswers, SurveyQuestion } from './api';

/**
 * Checking a visitor's answers before they reach the API, with the same rules
 * the API applies on submit (server/src/modules/survey/external/
 * externalSurvey.answers.ts), so a person learns about a problem on the
 * question itself and not after the last screen. The API checks again; this
 * only saves a round trip.
 */

/** Text lengths the API accepts (EXTERNAL_SURVEY_LIMITS.shortText / longText). */
export const SURVEY_TEXT_LIMITS = { shortText: 500, longText: 5000, name: 120 } as const;

/** RFC 5321's cap on an address, the same the API holds. */
const MAX_EMAIL_LENGTH = 254;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Why an answer is refused; each names a sentence in the page's copy (`surveyPublic.errors.*`). */
export type AnswerProblem = 'required' | 'email' | 'phone' | 'date' | 'number' | 'numberRange' | 'tooLong' | 'pickOption' | 'yesNo';

const OPTION_TYPES = new Set(['SINGLE_CHOICE', 'DROPDOWN', 'IMAGE_CHOICE']);

/** A screen that asks something; a SECTION only introduces the ones after it. */
export const isAnswerable = (question: SurveyQuestion): boolean => question.type !== 'SECTION';

export const answerableQuestions = (questions: readonly SurveyQuestion[]): SurveyQuestion[] => questions.filter(isAnswerable);

/** The trimmed text of a one-answer question. */
const textOf = (answer: SurveyAnswer | undefined): string => (answer?.value ?? '').trim();

/** The distinct, non-blank picks of a several-answer question. */
const picksOf = (answer: SurveyAnswer | undefined): string[] => [...new Set((answer?.values ?? []).map((v) => v.trim()).filter(Boolean))];

/** True when nothing was given: what only `required` can refuse. */
export function isBlank(question: SurveyQuestion, answer: SurveyAnswer | undefined): boolean {
  return question.type === 'MULTI_CHOICE' ? picksOf(answer).length === 0 : textOf(answer) === '';
}

function numberProblem(raw: string, min: number, max: number, integer: boolean): AnswerProblem | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || (integer && !Number.isInteger(n))) return 'number';
  return n < min || n > max ? 'numberRange' : null;
}

/** The bounds a number answer must sit within, for the hint and the check. */
export function numberBounds(question: SurveyQuestion): { min: number; max: number; integer: boolean } {
  if (question.type === 'RATING') return { min: 1, max: question.scale_max ?? 5, integer: true };
  if (question.type === 'NPS') return { min: 0, max: 10, integer: true };
  return { min: question.min_value ?? Number.NEGATIVE_INFINITY, max: question.max_value ?? Number.POSITIVE_INFINITY, integer: false };
}

export const isEmailAddress = (value: string): boolean => value.length <= MAX_EMAIL_LENGTH && EMAIL.test(value);

function textProblem(question: SurveyQuestion, raw: string): AnswerProblem | null {
  const max = question.type === 'LONG_TEXT' ? SURVEY_TEXT_LIMITS.longText : SURVEY_TEXT_LIMITS.shortText;
  if (raw.length > max) return 'tooLong';
  if (question.type === 'EMAIL' && !isEmailAddress(raw.toLowerCase())) return 'email';
  if (question.type === 'PHONE' && !PHONE_INTL_PLUS.test(raw)) return 'phone';
  if (question.type === 'DATE' && (!DATE_ONLY.test(raw) || Number.isNaN(Date.parse(raw)))) return 'date';
  return null;
}

/** What is wrong with one answer; null when it may go. */
export function answerProblem(question: SurveyQuestion, answer: SurveyAnswer | undefined): AnswerProblem | null {
  if (!isAnswerable(question)) return null;
  if (isBlank(question, answer)) return question.required ? 'required' : null;
  const known = new Set(question.options.map((o) => o.oid));
  if (question.type === 'MULTI_CHOICE') return picksOf(answer).every((v) => known.has(v)) ? null : 'pickOption';
  const raw = textOf(answer);
  if (OPTION_TYPES.has(question.type)) return known.has(raw) ? null : 'pickOption';
  switch (question.type) {
    case 'YES_NO':
      return raw === 'YES' || raw === 'NO' ? null : 'yesNo';
    case 'RATING':
    case 'NPS':
    case 'NUMBER': {
      const { min, max, integer } = numberBounds(question);
      return numberProblem(raw, min, max, integer);
    }
    default:
      return textProblem(question, raw);
  }
}

/** True when the answer counts towards progress: given and valid. */
const counts = (question: SurveyQuestion, answer: SurveyAnswer | undefined): boolean =>
  !isBlank(question, answer) && answerProblem(question, answer) === null;

/** How far through the survey the visitor is, 0 to 100: valid answers over questions asked. */
export function progressOf(questions: readonly SurveyQuestion[], answers: SurveyAnswers): number {
  const asked = answerableQuestions(questions);
  if (asked.length === 0) return 0;
  const done = asked.filter((q) => counts(q, answers[q.qid])).length;
  return Math.round((done / asked.length) * 100);
}

/** Every problem across the survey, keyed by question: the check before submit. */
export function surveyProblems(questions: readonly SurveyQuestion[], answers: SurveyAnswers): Record<string, AnswerProblem> {
  const problems: Record<string, AnswerProblem> = {};
  for (const question of questions) {
    const problem = answerProblem(question, answers[question.qid]);
    if (problem) problems[question.qid] = problem;
  }
  return problems;
}

/** The answers as the API takes them: only the given ones, in survey order. */
export function toAnswerInputs(questions: readonly SurveyQuestion[], answers: SurveyAnswers): { qid: string; value?: string; values?: string[] }[] {
  return answerableQuestions(questions)
    .filter((q) => !isBlank(q, answers[q.qid]))
    .map((q) => (q.type === 'MULTI_CHOICE' ? { qid: q.qid, values: picksOf(answers[q.qid]) } : { qid: q.qid, value: textOf(answers[q.qid]) }));
}

/** About how long the survey takes, in whole minutes: a quarter minute a question, at least one. */
export const estimatedMinutes = (questions: readonly SurveyQuestion[]): number => Math.max(1, Math.round(answerableQuestions(questions).length / 4));
