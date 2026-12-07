import type { useTranslation } from '@duncit/app-settings';
import { ONBOARDING_KINDS, onboardingKindLabel } from '../../utils/onboardingKinds';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Who a question is for: everyone first, then the five onboarding audiences in their usual order. */
export const QUESTION_KINDS = ['GENERAL', ...ONBOARDING_KINDS] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export const isQuestionKind = (value: string): value is QuestionKind =>
  (QUESTION_KINDS as readonly string[]).includes(value);

export const questionKindLabel = (kind: string, t: Translate): string =>
  kind === 'GENERAL' ? t('onboarding.onboardingQuestions.kindGeneral') : onboardingKindLabel(kind, t);

export const questionKindOptions = (t: Translate) =>
  QUESTION_KINDS.map((kind) => ({ value: kind, label: questionKindLabel(kind, t) }));

/** One row of the table, as `onboardingQuestionsTable` returns it. */
export interface OnboardingQuestionRow {
  id: string;
  kind: string;
  question: string;
  answer: string;
  tags: string[];
  is_active: boolean;
  sort_order: number;
  created_at?: string | null;
}
