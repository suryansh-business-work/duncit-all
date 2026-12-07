import { interpolate } from '@duncit/i18n';
import { SURVEY_TEXT_LIMITS, numberBounds, type AnswerProblem } from './answers';
import type { SurveyQuestion } from './api';

/**
 * Every sentence the survey page shows. The page resolves them with the site's
 * translator at build time (server copy first, the `surveyPublic` bundle in
 * @duncit/i18n as the fallback) and hands them to the script in `data-copy`,
 * so the script holds no words of its own. Placeholders such as `{percent}`
 * survive the build and are filled in on the page.
 */
export const SURVEY_COPY_KEYS = [
  'pageTitle',
  'loading',
  'brand',
  'notFound.title',
  'notFound.text',
  'notFound.cta',
  'error.title',
  'error.text',
  'error.retry',
  'closed.CLOSED.title',
  'closed.CLOSED.text',
  'closed.EXPIRED.title',
  'closed.EXPIRED.text',
  'closed.FULL.title',
  'closed.FULL.text',
  'welcome.kicker',
  'welcome.start',
  'welcome.resume',
  'welcome.minutes',
  'welcome.questions',
  'welcome.auth',
  'welcome.unauth',
  'progress.label',
  'progress.question',
  'nav.next',
  'nav.back',
  'nav.skip',
  'nav.enterHint',
  'question.required',
  'question.optional',
  'question.pickOne',
  'question.pickMany',
  'question.dropdown',
  'question.yes',
  'question.no',
  'question.rating',
  'question.npsLow',
  'question.npsHigh',
  'question.numberRange',
  'question.numberMin',
  'question.numberMax',
  'question.textPlaceholder',
  'question.emailPlaceholder',
  'question.phonePlaceholder',
  'question.charactersLeft',
  'question.shortcutHint',
  'question.section',
  'errors.required',
  'errors.email',
  'errors.phone',
  'errors.date',
  'errors.number',
  'errors.numberRange',
  'errors.tooLong',
  'errors.pickOption',
  'errors.yesNo',
  'errors.fixAnswers',
  'errors.generic',
  'errors.nameTooLong',
  'finish.title',
  'finish.auth',
  'finish.unauth',
  'finish.nameLabel',
  'finish.emailLabel',
  'finish.emailHint',
  'finish.submit',
  'finish.submitting',
  'code.title',
  'code.text',
  'code.saved',
  'code.label',
  'code.verify',
  'code.verifying',
  'code.resend',
  'code.resendIn',
  'code.resent',
  'code.testCode',
  'code.invalid',
  'code.expires',
  'code.notSent',
  'code.later',
  'thanks.title',
  'thanks.text',
  'thanks.emailed',
  'thanks.unverified',
] as const;

export type SurveyCopyKey = (typeof SURVEY_COPY_KEYS)[number];

export type SurveyCopy = Partial<Record<SurveyCopyKey, string>>;

/** One sentence, its placeholders filled; the key itself when the copy lacks it, so a gap is visible. */
export const say = (copy: SurveyCopy, key: SurveyCopyKey, vars?: Record<string, string | number>): string => interpolate(copy[key] ?? key, vars);

/** Reads `data-copy`; a broken attribute leaves every sentence showing its key rather than crashing the page. */
export function parseCopy(raw: string | undefined): SurveyCopy {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const copy: SurveyCopy = {};
    for (const key of SURVEY_COPY_KEYS) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === 'string') copy[key] = value;
    }
    return copy;
  } catch {
    return {};
  }
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The letter that picks option `index` (A for the first); '' past the alphabet. */
export const shortcutLetter = (index: number): string => ALPHABET.charAt(index);

/** The option a pressed key picks, or -1: letters for option lists. */
export function optionIndexForKey(key: string, count: number): number {
  const index = key.length === 1 ? ALPHABET.indexOf(key.toUpperCase()) : -1;
  return index < count ? index : -1;
}

/** Whole seconds until `until`, never below zero. */
export const secondsUntil = (until: number, now: number): number => Math.max(0, Math.ceil((until - now) / 1000));

/** The sentence for an answer problem, its numbers filled in from the question. */
export function problemText(copy: SurveyCopy, problem: AnswerProblem, question: SurveyQuestion): string {
  const { min, max } = numberBounds(question);
  const limit = question.type === 'LONG_TEXT' ? SURVEY_TEXT_LIMITS.longText : SURVEY_TEXT_LIMITS.shortText;
  return say(copy, `errors.${problem}`, { min, max: problem === 'tooLong' ? limit : max });
}
