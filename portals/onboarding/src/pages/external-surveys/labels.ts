import type { useTranslation } from '@duncit/app-settings';
import type {
  ExternalQuestionType,
  ExternalSurveyAudience,
  ExternalSurveyMode,
  ExternalSurveyResponseStatus,
  ExternalSurveyStatus,
} from '@duncit/gql-types';

export type Translate = ReturnType<typeof useTranslation>['t'];

/** The server's enums, in the order the screens list them. */
export const AUDIENCES: readonly ExternalSurveyAudience[] = [
  'VENUE',
  'HOST',
  'ECOMM',
  'CLUB_ADMIN',
  'FREELANCER',
  'CREATOR',
  'COMMUNITY',
  'MEMBER',
  'GENERAL',
];
export const MODES: readonly ExternalSurveyMode[] = ['UNAUTH', 'AUTH'];
export const STATUSES: readonly ExternalSurveyStatus[] = ['DRAFT', 'PUBLISHED', 'CLOSED'];
export const RESPONSE_STATUSES: readonly ExternalSurveyResponseStatus[] = ['IN_PROGRESS', 'COMPLETED'];
export const QUESTION_TYPES: readonly ExternalQuestionType[] = [
  'SECTION',
  'SHORT_TEXT',
  'LONG_TEXT',
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'DROPDOWN',
  'IMAGE_CHOICE',
  'YES_NO',
  'RATING',
  'NPS',
  'NUMBER',
  'EMAIL',
  'PHONE',
  'DATE',
];
export const LOG_EVENTS = [
  'SURVEY_CREATED',
  'SURVEY_UPDATED',
  'SURVEY_PUBLISHED',
  'SURVEY_CLOSED',
  'SURVEY_DELETED',
  'RESPONSE_SUBMITTED',
  'EMAIL_VERIFIED',
  'RESULTS_EMAILED',
  'RESPONSE_DELETED',
  'LINK_GENERATED',
] as const;
export const LOG_SOURCES = ['WEBSITE', 'APP', 'CRM_MANUAL', 'CRM_LINK', 'EARN_WEBSITE', 'PORTAL', 'MCP'] as const;

/** Question types that carry a list of options. */
export const OPTION_TYPES: ReadonlySet<ExternalQuestionType> = new Set(['SINGLE_CHOICE', 'MULTI_CHOICE', 'DROPDOWN', 'IMAGE_CHOICE']);

const COMMON = 'externalSurveys.common';

export const audienceLabel = (t: Translate, value: string) => t(`${COMMON}.audience.${value}`);
export const modeLabel = (t: Translate, value: string) => t(`${COMMON}.mode.${value}`);
export const statusLabel = (t: Translate, value: string) => t(`${COMMON}.status.${value}`);
export const questionTypeLabel = (t: Translate, value: string) => t(`${COMMON}.questionType.${value}`);
export const responseStatusLabel = (t: Translate, value: string) => t(`${COMMON}.responseStatus.${value}`);
export const logEventLabel = (t: Translate, value: string) => t(`externalSurveys.logs.event.${value}`);
export const logSourceLabel = (t: Translate, value: string) => t(`externalSurveys.logs.source.${value}`);

/** `{ value, label }` pairs for a select or a table enum filter. */
export const optionsOf = (values: readonly string[], label: (t: Translate, value: string) => string, t: Translate) =>
  values.map((value) => ({ value, label: label(t, value) }));

export const STATUS_COLOR: Record<string, 'default' | 'success' | 'warning'> = {
  DRAFT: 'default',
  PUBLISHED: 'success',
  CLOSED: 'warning',
};

/** A 0–1 rate as a whole percentage; `null` (too few answers to say) reads as such, never as 0 %. */
export const rateText = (t: Translate, rate: number | null | undefined): string =>
  rate == null ? t('externalSurveys.format.notEnoughData') : `${Math.round(rate * 100)}%`;

/** Seconds as minutes and seconds ("2 min 5 s"); `null` reads as a dash. */
export const durationText = (t: Translate, seconds: number | null | undefined): string => {
  if (seconds == null) return '—';
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (minutes === 0) return t('externalSurveys.format.seconds', { vars: { s: rest } });
  return t('externalSurveys.format.minutesSeconds', { vars: { m: minutes, s: rest } });
};
