import type { ExternalQuestionType, ExternalSurveyAudience, ExternalSurveyInput, ExternalSurveyMode } from '@duncit/gql-types';
import { OPTION_TYPES } from '../labels';
import type { BuilderQuestion, ExternalSurveyDetail } from '../queries';

/** The limits the server enforces (externalSurvey.constants.ts EXTERNAL_SURVEY_LIMITS). */
export const SURVEY_LIMITS = {
  title: 160,
  description: 2000,
  questions: 100,
  questionTitle: 300,
  questionDescription: 1000,
  options: 30,
  optionLabel: 200,
  placeholder: 120,
  thankYouTitle: 160,
  thankYouMessage: 1000,
  ctaLabel: 60,
  url: 2048,
  ratingMin: 3,
  ratingMax: 10,
  responseLimit: 1_000_000,
} as const;

export const DEFAULT_RATING_SCALE = 5;

export interface OptionValues {
  oid: string | null;
  label: string;
  image_url: string | null;
}

/** Numbers are typed into text boxes, so the form keeps them as text and converts on save. */
export interface QuestionValues {
  qid: string | null;
  type: ExternalQuestionType;
  title: string;
  description: string;
  required: boolean;
  image_url: string | null;
  placeholder: string;
  options: OptionValues[];
  min_value: string;
  max_value: string;
  scale_max: string;
}

export interface ExternalSurveyFormValues {
  title: string;
  description: string;
  audience: ExternalSurveyAudience;
  mode: ExternalSurveyMode;
  cover_image_url: string | null;
  thank_you_title: string;
  thank_you_message: string;
  cta_label: string;
  cta_url: string;
  show_progress: boolean;
  close_at: Date | null;
  response_limit: string;
  questions: QuestionValues[];
}

export const emptyOption = (): OptionValues => ({ oid: null, label: '', image_url: null });

/** A new question of one type, with the two blank options a choice question starts from. */
export const newQuestion = (type: ExternalQuestionType): QuestionValues => ({
  qid: null,
  type,
  title: '',
  description: '',
  required: type !== 'SECTION',
  image_url: null,
  placeholder: '',
  options: OPTION_TYPES.has(type) ? [emptyOption(), emptyOption()] : [],
  min_value: '',
  max_value: '',
  scale_max: String(DEFAULT_RATING_SCALE),
});

/** A copy that is saved as a question of its own: the server mints new ids for it and its options. */
export const copyQuestion = (question: QuestionValues): QuestionValues => ({
  ...question,
  qid: null,
  options: question.options.map((option) => ({ ...option, oid: null })),
});

export const emptySurveyForm = (): ExternalSurveyFormValues => ({
  title: '',
  description: '',
  audience: 'GENERAL',
  mode: 'UNAUTH',
  cover_image_url: null,
  thank_you_title: '',
  thank_you_message: '',
  cta_label: '',
  cta_url: '',
  show_progress: true,
  close_at: null,
  response_limit: '',
  questions: [],
});

const numberText = (value: number | null | undefined) => (value == null ? '' : String(value));

const toQuestionValues = (q: BuilderQuestion): QuestionValues => ({
  qid: q.qid,
  type: q.type,
  title: q.title,
  description: q.description ?? '',
  required: q.required,
  image_url: q.image_url ?? null,
  placeholder: q.placeholder ?? '',
  options: q.options.map((o) => ({ oid: o.oid, label: o.label, image_url: o.image_url ?? null })),
  min_value: numberText(q.min_value),
  max_value: numberText(q.max_value),
  scale_max: String(q.scale_max ?? DEFAULT_RATING_SCALE),
});

export const toSurveyForm = (survey: ExternalSurveyDetail): ExternalSurveyFormValues => ({
  title: survey.title,
  description: survey.description,
  audience: survey.audience,
  mode: survey.mode,
  cover_image_url: survey.cover_image_url ?? null,
  thank_you_title: survey.thank_you_title,
  thank_you_message: survey.thank_you_message,
  cta_label: survey.cta_label ?? '',
  cta_url: survey.cta_url ?? '',
  show_progress: survey.show_progress,
  close_at: survey.close_at ? new Date(survey.close_at) : null,
  response_limit: numberText(survey.response_limit),
  questions: survey.questions.map(toQuestionValues),
});

const blankToNull = (value: string) => value.trim() || null;
const numberOrNull = (value: string) => (value.trim() === '' ? null : Number(value));

/** The form as the server's ExternalSurveyInput: blanks become null, numbers become numbers, only a type's own fields are sent. */
export const toSurveyInput = (values: ExternalSurveyFormValues): ExternalSurveyInput => ({
  title: values.title.trim(),
  description: values.description.trim(),
  audience: values.audience,
  mode: values.mode,
  cover_image_url: values.cover_image_url || null,
  thank_you_title: values.thank_you_title.trim(),
  thank_you_message: values.thank_you_message.trim(),
  cta_label: blankToNull(values.cta_label),
  cta_url: blankToNull(values.cta_url),
  show_progress: values.show_progress,
  close_at: values.close_at ? values.close_at.toISOString() : null,
  response_limit: numberOrNull(values.response_limit),
  questions: values.questions.map((q) => ({
    ...(q.qid ? { qid: q.qid } : {}),
    type: q.type,
    title: q.title.trim(),
    description: blankToNull(q.description),
    required: q.type === 'SECTION' ? false : q.required,
    image_url: q.image_url || null,
    placeholder: blankToNull(q.placeholder),
    options: OPTION_TYPES.has(q.type)
      ? q.options.map((o) => ({ ...(o.oid ? { oid: o.oid } : {}), label: o.label.trim(), image_url: o.image_url || null }))
      : [],
    min_value: q.type === 'NUMBER' ? numberOrNull(q.min_value) : null,
    max_value: q.type === 'NUMBER' ? numberOrNull(q.max_value) : null,
    scale_max: q.type === 'RATING' ? Number(q.scale_max) : null,
  })),
});

/** Where the builder's pictures (cover, question and option images) are filed in ImageKit. */
export const IMAGE_FOLDER = '/surveys/external';
