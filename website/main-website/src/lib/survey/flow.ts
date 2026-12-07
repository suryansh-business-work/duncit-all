import { answerProblem, isAnswerable, type AnswerProblem } from './answers';
import type { ClosedReason, PublicSurvey, SurveyAnswers, SurveyQuestion } from './api';

/**
 * The order of the survey page's screens: a welcome, one screen per question
 * (a SECTION is a card of its own that introduces what follows), the finish
 * screen with the human check (and the email, for an email-verified survey),
 * then the code and the thanks, which the page reaches by answering, not by
 * stepping.
 */

export type SurveyStep = { kind: 'welcome' } | { kind: 'question'; question: SurveyQuestion; number: number; total: number } | { kind: 'section'; question: SurveyQuestion } | { kind: 'finish' };

export function surveySteps(survey: Pick<PublicSurvey, 'questions'>): SurveyStep[] {
  const total = survey.questions.filter(isAnswerable).length;
  let number = 0;
  const middle = survey.questions.map((question): SurveyStep => {
    if (!isAnswerable(question)) return { kind: 'section', question };
    number += 1;
    return { kind: 'question', question, number, total };
  });
  return [{ kind: 'welcome' }, ...middle, { kind: 'finish' }];
}

/** A remembered step that no longer exists (the survey was edited) starts again from the welcome. */
export const clampStep = (steps: readonly SurveyStep[], step: number): number => (step >= 0 && step < steps.length ? step : 0);

/** What stops the visitor leaving this screen forwards; null when they may go on. */
export function stepProblem(step: SurveyStep, answers: SurveyAnswers): AnswerProblem | null {
  return step.kind === 'question' ? answerProblem(step.question, answers[step.question.qid]) : null;
}

/** The first screen holding one of the given question ids: where the API's complaints send the visitor back to. */
export function firstStepOf(steps: readonly SurveyStep[], qids: readonly string[]): number {
  const wanted = new Set(qids);
  return steps.findIndex((step) => step.kind === 'question' && wanted.has(step.question.qid));
}

/** Why the survey takes no answers, in the words the page has a screen for. */
export function closedState(survey: Pick<PublicSurvey, 'accepting' | 'closed_reason'>): ClosedReason | null {
  if (survey.accepting) return null;
  return survey.closed_reason === 'EXPIRED' || survey.closed_reason === 'FULL' ? survey.closed_reason : 'CLOSED';
}

/** A call-to-action link worth showing: a label and a web address (the builder takes http and https only). */
export function safeCta(survey: Pick<PublicSurvey, 'cta_label' | 'cta_url'>): { label: string; url: string } | null {
  const label = survey.cta_label?.trim();
  const url = survey.cta_url?.trim();
  if (!label || !url) return null;
  try {
    return ['https:', 'http:'].includes(new URL(url).protocol) ? { label, url } : null;
  } catch {
    return null;
  }
}
