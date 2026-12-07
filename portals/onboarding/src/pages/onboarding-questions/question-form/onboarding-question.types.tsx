import { isQuestionKind, type OnboardingQuestionRow, type QuestionKind } from '../question-kinds';

/** Same limits the server enforces (onboardingQuestion.model.ts). */
export const QUESTION_LIMITS = { question: 500, answer: 5000, tag: 40, tags: 10 } as const;

/** Tags are typed as one comma-separated line and split on save. */
export interface OnboardingQuestionFormValues {
  kind: QuestionKind;
  question: string;
  answer: string;
  tags: string;
  sort_order: number;
  is_active: boolean;
}

export const emptyQuestionForm = (): OnboardingQuestionFormValues => ({
  kind: 'GENERAL',
  question: '',
  answer: '',
  tags: '',
  sort_order: 0,
  is_active: true,
});

export const toQuestionForm = (row: OnboardingQuestionRow): OnboardingQuestionFormValues => ({
  kind: isQuestionKind(row.kind) ? row.kind : 'GENERAL',
  question: row.question,
  answer: row.answer,
  tags: row.tags.join(', '),
  sort_order: row.sort_order,
  is_active: row.is_active,
});

/** The comma-separated line as a clean list: trimmed, blanks dropped, duplicates removed. */
export const splitTags = (line: string): string[] => [
  ...new Set(
    line
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
  ),
];

export const toQuestionInput = (values: OnboardingQuestionFormValues) => ({
  kind: values.kind,
  question: values.question.trim(),
  answer: values.answer.trim(),
  tags: splitTags(values.tags),
  sort_order: values.sort_order,
  is_active: values.is_active,
});
